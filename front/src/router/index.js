import { createRouter, createWebHistory } from 'vue-router'
import PocketbookView from '../views/CollectionWorkspace.vue'
import {accountState,refreshAccount} from '../lib/account-session'
import {createAccountGuard} from '../lib/account-guard'

const routes = [
  { path: '/shared/:token', name: 'shared-binder', component: () => import('../views/SharedBinderView.vue') },
  { path: '/conversations/:id?', name: 'conversations', meta: { requiresAuth: true }, component: () => import('../views/ConversationsView.vue') },
  { path: '/login', name: 'login', component: () => import('../views/AccountView.vue') },
  { path: '/signup', name: 'signup', component: () => import('../views/AccountView.vue') },
  { path: '/mypage', name: 'mypage', meta: { requiresAuth: true }, component: () => import('../views/AccountView.vue') },
  {
    path: '/',
    name: 'home',
    meta: { requiresAuth: true },
    component: PocketbookView
  },
  { path: '/cards', name: 'cards', meta: { requiresAuth: true }, component: PocketbookView },
  { path: '/catalog', name: 'catalog', meta: { requiresAuth: true }, component: () => import('../views/CatalogView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes
})

router.beforeEach(createAccountGuard({state:accountState,refresh:refreshAccount}))

export default router
