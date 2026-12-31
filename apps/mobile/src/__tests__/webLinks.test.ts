import { screenFor } from "../share/webLinks";
import links from "../share/webLinks.json";

// The app's code has no Node, so neither do its types.
declare const __dirname: string;
const { existsSync } = jest.requireActual<{
  existsSync: (path: string) => boolean;
}>("fs");

const ID = "0b8f3c1e-7a52-4d0b-9c3e-1f2a3b4c5d6e";
const SITE = "https://wearwiseweb.me";

test.each([
  ["/week", "/week"],
  ["/week/", "/week"],
  ["/week?from=mail#top", "/week"],
  [`/wardrobe/${ID}`, `/item/${ID}`],
  [`/wardrobe/${ID}/edit`, `/item/edit/${ID}`],
  [`/outfits/${ID}`, `/outfit/${ID}`],
  ["/outfits/suggest", "/suggest"],
])("the website's %s is the app's %s", (web, app) => {
  expect(screenFor(SITE + web)).toBe(app);
});

test("a piece to dress around comes along", () => {
  expect(screenFor(`${SITE}/outfits/suggest?with=${ID}`)).toEqual({
    pathname: "/suggest",
    params: { with: ID },
  });
  expect(screenFor(`${SITE}/outfits/suggest?with=../x`)).toBe("/suggest");
});

test.each([
  `${SITE}/`,
  `${SITE}/home`,
  `${SITE}/settings?notice=linked`,
  `${SITE}/wardrobe/colours`,
  `${SITE}/reset-password?token=abc`,
  `${SITE}/wardrobe/not-an-id`,
  "https://wearwiseweb.me.example.com/week",
  "https://example.com/week",
  "http://wearwiseweb.me/week",
])("the app has no screen for %s", (address) => {
  expect(screenFor(address)).toBeNull();
});

test("every page in the list exists on the website and in the app", () => {
  const web = `${__dirname}/../../../web/app/(app)`;
  const app = `${__dirname}/../../app`;
  for (const link of links) {
    const page = link.web.replace(":id", "[id]");
    expect([link.web, existsSync(`${web}${page}/page.tsx`)]).toEqual([
      link.web,
      true,
    ]);
    const screen = link.app.replace(":id", "[id]");
    const files = [
      `${screen}.tsx`,
      `${screen}/index.tsx`,
      `/(tabs)${screen}.tsx`,
    ];
    expect([link.app, files.some((f) => existsSync(app + f))]).toEqual([
      link.app,
      true,
    ]);
  }
});
