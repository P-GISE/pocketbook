export function createAccountGuard({state,refresh}) {
    return async to => {
        await refresh()
        const authenticated=Boolean(state.user)&&!state.error
        if(to.meta.requiresAuth&&!authenticated)return {name:'login',query:{redirect:to.fullPath},replace:true}
        if(authenticated&&['login','signup'].includes(to.name))return {name:'home',replace:true}
        return true
    }
}
