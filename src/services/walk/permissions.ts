import { Permission, PermissionsAndroid, Platform } from 'react-native';

const { ACTIVITY_RECOGNITION, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, POST_NOTIFICATIONS, ACCESS_BACKGROUND_LOCATION } =
  PermissionsAndroid.PERMISSIONS;

export const WALK_PERMISSIONS = {
  activity: ACTIVITY_RECOGNITION,
  location: ACCESS_FINE_LOCATION,
  notifications: POST_NOTIFICATIONS,
  /** Only to locate again after the phone restarts. */
  background: ACCESS_BACKGROUND_LOCATION,
  /** Health Connect: the steps the phone counted while the app was not counting. */
  phoneSteps: 'android.permission.health.READ_STEPS' as Permission,
} satisfies Record<string, Permission>;

export type WalkPermission = keyof typeof WALK_PERMISSIONS;
export type WalkPermissions = Record<WalkPermission, boolean>;

export async function checkWalkPermissions(): Promise<WalkPermissions> {
  const entries = Object.entries(WALK_PERMISSIONS).map(async ([name, permission]) => [name, await PermissionsAndroid.check(permission)]);
  return Object.fromEntries(await Promise.all(entries));
}

/** Health Connect has its own screen, so it is asked on its own. It came with Android 14. */
export async function requestPhoneSteps(): Promise<void> {
  if (Number(Platform.Version) >= 34) await PermissionsAndroid.request(WALK_PERMISSIONS.phoneSteps);
}

export async function requestWalkPermissions(): Promise<WalkPermissions> {
  await PermissionsAndroid.requestMultiple([ACTIVITY_RECOGNITION, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, POST_NOTIFICATIONS]);
  // Android only accepts this one on its own, once the location is allowed.
  if (await PermissionsAndroid.check(ACCESS_FINE_LOCATION)) await PermissionsAndroid.request(ACCESS_BACKGROUND_LOCATION);
  await requestPhoneSteps();
  return checkWalkPermissions();
}
