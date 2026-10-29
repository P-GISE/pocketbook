import { createRouter, createWebHistory } from 'vue-router'
import PocketbookView from '../views/PocketbookView.vue'

const routes = [
  {
    path: '/',
    name: 'home',
    component: PocketbookView
  },
  { path: '/cards', name: 'cards', component: PocketbookView },
  { path: '/catalog', name: 'catalog', component: () => import('../views/CatalogView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

export default router
