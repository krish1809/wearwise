// The cookies the API sets on sign-in (backend/app/api/auth_cookies.py): the access cookie,
// whose name has the __Host- prefix in production, and, until every browser has signed in
// again, the session cookie from before. The page can't read their values (httpOnly), but the
// server-side proxy can see whether one is there.
export const SIGNED_IN_COOKIES = [
  "__Host-wearwise_access",
  "wearwise_access",
  "wearwise_session",
];
