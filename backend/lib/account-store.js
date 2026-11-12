const {randomBytes,randomUUID}=require('node:crypto')
const security=require('./account-security')
const {emailValue,nicknameValue,passwordValue,hashPassword,publicUser,tokenHash,SESSION_MS,fail}=security

function createAccountStore({pool,now=Date.now}={}) {
    if(!pool)throw Error('데이터베이스 연결 풀이 필요합니다.')
    const duplicate=error=>error.code==='ER_DUP_ENTRY'||error.code==='23505'
    const select=async(db,sql,args=[])=>{const [rows]=await db.execute(sql,args);return rows}
    const byId=async(id,db=pool,lock=false)=>(await select(db,'SELECT * FROM app_users WHERE id=?'+(lock?' FOR UPDATE':''),[id]))[0]
    const unchanged=(a,b)=>a&&b&&a.password_hash===b.password_hash&&a.email===b.email&&Number(a.auth_version)===Number(b.auth_version)
    const validToken=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)
    async function transaction(operation) {
        const conn=await pool.getConnection()
        try {
            await conn.beginTransaction()
            try {const result=await operation(conn);await conn.commit();return result}
            catch(error){await conn.rollback();throw error}
        } catch(error) {
            if(duplicate(error))throw fail(409,'이미 사용 중인 이메일입니다.')
            throw error
        } finally {conn.release()}
    }
    async function assertSession(db,id,token) {
        if(!validToken(token))throw fail(401,'다시 로그인해주세요.')
        const rows=await select(db,'SELECT token_hash FROM app_sessions WHERE token_hash=? AND user_id=? AND expires_at>? FOR UPDATE',[tokenHash(token),id,now()])
        if(!rows.length)throw fail(401,'다시 로그인해주세요.')
    }
    async function issueLocked(db,id) {
        const token=randomBytes(32).toString('hex'),time=now()
        await db.execute('DELETE FROM app_sessions WHERE user_id=? AND expires_at<=?',[id,time])
        const older=await select(db,'SELECT token_hash FROM app_sessions WHERE user_id=? ORDER BY created_at DESC,token_hash',[id])
        for(const row of older.slice(9))await db.execute('DELETE FROM app_sessions WHERE token_hash=?',[row.token_hash])
        await db.execute('INSERT INTO app_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)',[tokenHash(token),id,time,time+SESSION_MS])
        return token
    }
    async function logout(token,db=pool) {
        if(validToken(token))await db.execute('DELETE FROM app_sessions WHERE token_hash=?',[tokenHash(token)])
    }
    async function verifiedRow(email,password) {
        let normalized
        try {normalized=emailValue(email)}catch {normalized=''}
        const row=normalized?(await select(pool,'SELECT * FROM app_users WHERE email=?',[normalized]))[0]:null
        if(!await security.passwordMatches(password,row?.password_hash)||!row||!unchanged(await byId(row.id),row))throw fail(401,'이메일 또는 비밀번호를 확인해주세요.')
        return row
    }
    async function mutate(id,token,snapshot,operation) {
        return transaction(async conn=>{
            const current=await byId(id,conn,true)
            await assertSession(conn,id,token)
            if(!unchanged(current,snapshot))throw fail(409,'계정이 변경되었습니다. 다시 로그인해주세요.')
            return operation(conn,current)
        })
    }
    return {
        async issueSession(id) {
            return transaction(async conn=>{if(!await byId(id,conn,true))throw fail(401,'다시 로그인해주세요.');return issueLocked(conn,id)})
        },
        async register({email,nickname,password}) {
            email=emailValue(email);nickname=nicknameValue(nickname);passwordValue(password)
            if((await select(pool,'SELECT id FROM app_users WHERE email=?',[email])).length)throw fail(409,'이미 사용 중인 이메일입니다.')
            const hash=await hashPassword(password),id=randomUUID()
            try {await pool.execute('INSERT INTO app_users(id,email,nickname,password_hash,created_at) VALUES(?,?,?,?,?)',[id,email,nickname,hash,now()])}
            catch(error){if(duplicate(error))throw fail(409,'이미 사용 중인 이메일입니다.');throw error}
            return publicUser(await byId(id))
        },
        async authenticate(email,password) {return publicUser(await verifiedRow(email,password))},
        async login(email,password,oldToken) {
            const snapshot=await verifiedRow(email,password)
            return transaction(async conn=>{
                const current=await byId(snapshot.id,conn,true)
                if(!unchanged(current,snapshot))throw fail(401,'이메일 또는 비밀번호를 확인해주세요.')
                await logout(oldToken,conn)
                return {user:publicUser(current),token:await issueLocked(conn,current.id)}
            })
        },
        async session(token) {
            if(!validToken(token))return null
            const rows=await select(pool,'SELECT u.* FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',[tokenHash(token),now()])
            return publicUser(rows[0])
        },
        logout,
        async update(id,fields,sessionToken) {
            const row=await byId(id)
            if(!row)throw fail(401,'다시 로그인해주세요.')
            const email=fields.email===undefined?row.email:emailValue(fields.email)
            const nickname=fields.nickname===undefined?row.nickname:nicknameValue(fields.nickname)
            const rotate=email!==row.email
            if(rotate&&!await security.passwordMatches(fields.currentPassword,row.password_hash))throw fail(401,'현재 비밀번호를 확인해주세요.')
            return mutate(id,sessionToken,row,async conn=>{
                await conn.execute('UPDATE app_users SET email=?,nickname=?,auth_version=auth_version+1 WHERE id=?',[email,nickname,id])
                let token
                if(rotate){await conn.execute('DELETE FROM app_sessions WHERE user_id=?',[id]);token=await issueLocked(conn,id)}
                return {user:publicUser(await byId(id,conn)),token}
            })
        },
        async changePassword(id,currentPassword,newPassword,sessionToken) {
            passwordValue(newPassword)
            const row=await byId(id)
            if(!row||!await security.passwordMatches(currentPassword,row.password_hash))throw fail(401,'현재 비밀번호를 확인해주세요.')
            const hash=await hashPassword(newPassword)
            return mutate(id,sessionToken,row,async conn=>{
                await conn.execute('UPDATE app_users SET password_hash=?,auth_version=auth_version+1 WHERE id=?',[hash,id])
                await conn.execute('DELETE FROM app_sessions WHERE user_id=?',[id])
                return {user:publicUser(await byId(id,conn)),token:await issueLocked(conn,id)}
            })
        },
        async remove(id,currentPassword,confirmation,sessionToken) {
            const row=await byId(id)
            if(!row||!await security.passwordMatches(currentPassword,row.password_hash))throw fail(401,'현재 비밀번호를 확인해주세요.')
            if(confirmation!==row.email)throw fail(400,'탈퇴할 계정의 이메일을 정확히 입력해주세요.')
            await mutate(id,sessionToken,row,conn=>conn.execute('DELETE FROM app_users WHERE id=?',[id]))
        }
    }
}
module.exports={createAccountStore,SESSION_MS}
