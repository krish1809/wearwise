// The access cookie the API sets on sign-in (backend/app/api/auth_cookies.py), whose name has
// the __Host- prefix in production. The page can't read its value (httpOnly), but the
// server-side proxy can see whether one is there.
export const SIGNED_IN_COOKIES = ["__Host-wearwise_access", "wearwise_access"];
