import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    name: 'Home',
    // We will replace this with a proper HomeView later
    component: () => import('../components/HelloWorld.vue') 
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router
