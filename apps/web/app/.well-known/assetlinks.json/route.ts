import { connection } from "next/server";

// Tells Android that WearWise's app may open links to this site. ANDROID_APP_FINGERPRINTS holds
// the SHA-256 fingerprints of the keys the store's app is signed with, comma-separated: public
// values, from Google Play Console's "Play app signing" page. Without them there's no such file,
// and every link opens in the browser.
const APP_ID = "me.wearwiseweb.app";
const FINGERPRINT = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export async function GET() {
  await connection();
  const fingerprints = (process.env.ANDROID_APP_FINGERPRINTS ?? "")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => FINGERPRINT.test(value));
  if (fingerprints.length === 0) return new Response(null, { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: APP_ID,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
}
