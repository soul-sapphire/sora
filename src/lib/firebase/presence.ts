"use client";

import {
  ref,
  onValue,
  set,
  update,
  onDisconnect,
  serverTimestamp,
  off,
  type Unsubscribe,
} from "firebase/database";
import { getRealtimeDb } from "@/lib/firebase/client";
import type {
  AvatarType,
  PresenceActiveTransfer,
  SoraPresence,
} from "@/lib/types/sora";

export interface PresenceIdentity {
  uid: string;
  nickname: string;
  avatarValue: string;
  avatarType: AvatarType;
  accentColor: string;
  deviceLabel: string;
}

export function subscribeRoomPresence(
  roomCode: string,
  onUpdate: (members: SoraPresence[]) => void
): () => void {
  const rtdb = getRealtimeDb();
  if (!rtdb) {
    onUpdate([]);
    return () => {};
  }

  const roomPresenceRef = ref(rtdb, `presence/${roomCode}`);
  const unsub: Unsubscribe = onValue(roomPresenceRef, (snapshot) => {
    const val = snapshot.val() as Record<string, SoraPresence> | null;
    if (!val) {
      onUpdate([]);
      return;
    }
    const list = Object.values(val).filter((m) => m && m.online);
    onUpdate(list);
  });

  return () => {
    unsub();
    off(roomPresenceRef);
  };
}

export function connectPresence(
  roomCode: string,
  identity: PresenceIdentity
): () => void {
  const rtdb = getRealtimeDb();
  if (!rtdb) return () => {};

  const connectedRef = ref(rtdb, ".info/connected");
  const myPresenceRef = ref(rtdb, `presence/${roomCode}/${identity.uid}`);

  const unsub = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;

    onDisconnect(myPresenceRef)
      .remove()
      .then(() => {
        set(myPresenceRef, {
          uid: identity.uid,
          nickname: identity.nickname,
          avatarValue: identity.avatarValue,
          avatarType: identity.avatarType,
          accentColor: identity.accentColor,
          deviceLabel: identity.deviceLabel,
          online: true,
          lastChanged: serverTimestamp(),
          activeTransfer: null,
          localCandidateSubnet: null,
        });
      })
      .catch(() => {
        // Ignore transient disconnect errors
      });
  });

  return () => {
    unsub();
    off(connectedRef);
    set(myPresenceRef, null).catch(() => {});
  };
}

export async function updateActiveTransferTelemetry(
  roomCode: string,
  uid: string,
  activeTransfer: PresenceActiveTransfer | null
): Promise<void> {
  const rtdb = getRealtimeDb();
  if (!rtdb) return;
  const myPresenceRef = ref(rtdb, `presence/${roomCode}/${uid}`);
  await update(myPresenceRef, {
    activeTransfer,
    lastChanged: serverTimestamp(),
  }).catch(() => {});
}

export async function updateLocalSubnetHint(
  roomCode: string,
  uid: string,
  localCandidateSubnet: string | null
): Promise<void> {
  const rtdb = getRealtimeDb();
  if (!rtdb) return;
  const myPresenceRef = ref(rtdb, `presence/${roomCode}/${uid}`);
  await update(myPresenceRef, {
    localCandidateSubnet,
  }).catch(() => {});
}
