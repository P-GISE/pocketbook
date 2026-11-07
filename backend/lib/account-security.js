const {randomBytes,randomUUID,createHash,scrypt,timingSafeEqual} = require('node:crypto')
const {promisify} = require('node:util')
const derive = promisify(scrypt)
const SESSION_MS = 7*24*60*60*1000
const fail = (status,message) => Object.assign(Error(message),{status})
let hashing = 0

function emailValue(value) {
    const email=typeof value==='string'?value.trim().toLowerCase():''
    if(email.length>254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email)) throw fail(400,'올바른 이메일 주소를 입력해주세요.')
    return email
}
function nicknameValue(value) {
    const nickname=typeof value==='string'?value.trim():''
    if(!nickname || nickname.length>40 || /[\u0000-\u001f\u007f]/.test(nickname)) throw fail(400,'닉네임은 1~40자로 입력해주세요.')
    return nickname
}
function passwordValue(value) {
    if(typeof value!=='string' || value.length<12 || value.length>128 || !value.trim()) throw fail(400,'비밀번호는 12~128자로 입력해주세요.')
    return value
}
async function keyFor(password,salt) {
    if(hashing>=2) throw fail(503,'로그인 요청을 처리 중입니다. 잠시 후 다시 시도해주세요.')
    hashing++
    try {return await derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})}
    finally {hashing--}
}
async function hashPassword(password) {
    const salt=randomBytes(16).toString('hex')
    return 'scrypt$'+salt+'$'+(await keyFor(password,salt)).toString('hex')
}
async function passwordMatches(password,hash) {
    if(typeof password!=='string' || password.length>128) return false
    const parts=String(hash||'').split('$')
    const valid=parts.length===3 && parts[0]==='scrypt' && /^[a-f0-9]{32}$/.test(parts[1]) && /^[a-f0-9]{64}$/.test(parts[2])
    const actual=await keyFor(password,valid?parts[1]:'00000000000000000000000000000000')
    return timingSafeEqual(actual,Buffer.from(valid?parts[2]:'0'.repeat(64),'hex')) && valid
}
const publicUser = row => row?{id:row.id,email:row.email,nickname:row.nickname,createdAt:new Date(Number(row.created_at)).toISOString()}:null
const tokenHash = token => createHash('sha256').update(token).digest('hex')

module.exports={emailValue,nicknameValue,passwordValue,hashPassword,passwordMatches,publicUser,tokenHash,SESSION_MS,fail}
