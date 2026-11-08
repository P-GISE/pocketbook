import {reactive} from 'vue'
import {createAccountClient} from './account-client'
export const accountClient=createAccountClient()
export const accountState=reactive({user:null,ready:false,error:''})
let generation=0
export function setAccount(user) {
    generation++
    accountState.user=user
    accountState.ready=true
    accountState.error=''
}
export async function refreshAccount() {
    const current=++generation
    try {
        const data=await accountClient.me()
        if(current===generation){accountState.user=data.user;accountState.error=''}
    } catch(error){if(current===generation){accountState.user=null;accountState.error=error.message}}
    finally {if(current===generation)accountState.ready=true}
}
