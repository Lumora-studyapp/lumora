import ids from "./native-app-ids.json" with { type: "json" };

const [command, ...args] = process.argv.slice(2);
const platform = args.find(argument => argument === "ios" || argument === "android");
if ((command === "sync" || command === "copy") && !platform) {
  throw new Error("Specify ios or android when copying or syncing Lumora. The two apps use different IDs.");
}

export const appId = platform === "ios" ? ids.ios : ids.android;
export const appName = "Lumora";
export const webDir = "dist";
export const ios = { backgroundColor: "#FAF7FC" };
