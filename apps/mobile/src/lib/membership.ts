import { File, Paths } from "expo-file-system";

/** What the app remembers about its network while the VPN, and with it the agent, is off. */
export type Membership = {
  readonly networkName: string;
  readonly managed: boolean;
};

const membershipFile = () => new File(Paths.document, "membership.json");

export function loadMembership(): Membership | null {
  const file = membershipFile();
  if (!file.exists) return null;
  try {
    return JSON.parse(file.textSync()) as Membership;
  } catch {
    return null;
  }
}

export function saveMembership(membership: Membership) {
  const file = membershipFile();
  if (!file.exists) file.create();
  file.write(JSON.stringify(membership));
}

export function clearMembership() {
  const file = membershipFile();
  if (file.exists) file.delete();
}
