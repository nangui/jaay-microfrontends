/** Pages of the shop space and the back office need a session; each sends the wrong role home. */
export default defineNuxtRouteMiddleware((to) => {
  const { session, home } = useSession();
  if (!session.value) return navigateTo({ path: '/connexion', query: { next: to.fullPath } });
  const expected = home();
  if (!to.path.startsWith(expected)) return navigateTo(expected);
});
