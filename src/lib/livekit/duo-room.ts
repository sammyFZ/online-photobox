"use client";

import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  createLocalVideoTrack,
  type LocalVideoTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client";

export type DuoLiveKitConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "unavailable";

export interface DuoLiveKitCallbacks {
  onConnectionStateChange?: (state: DuoLiveKitConnectionState) => void;
  onLocalStreamReady?: (stream: MediaStream) => void;
  onRemoteVideoAttached?: (
    track: RemoteTrack,
    participant: RemoteParticipant,
  ) => void;
  onRemoteVideoDetached?: () => void;
  onPeerPresenceChange?: (peerConnected: boolean) => void;
}

/**
 * Wrapper `livekit-client` khusus Mode Duo DuoSnap:
 * - Hanya mempublikasikan video kamera lokal (`1280×960` ideal, audio OFF demi privasi photobox).
 * - Menyediakan attach/detach bersih ke `<video playsInline muted autoPlay>` serta `disconnect()` tanpa memory/camera leak.
 */
export class DuoLiveKitClient {
  private room: Room | null = null;
  private localVideoTrack: LocalVideoTrack | null = null;
  private remoteVideoTrack: RemoteTrack | null = null;
  private localVideoEl: HTMLVideoElement | null = null;
  private remoteVideoEl: HTMLVideoElement | null = null;
  private callbacks: DuoLiveKitCallbacks;

  constructor(callbacks: DuoLiveKitCallbacks = {}) {
    this.callbacks = callbacks;
  }

  attachLocalVideoElement(el: HTMLVideoElement | null): void {
    if (this.localVideoEl && this.localVideoEl !== el && this.localVideoTrack) {
      this.localVideoTrack.detach(this.localVideoEl);
      this.localVideoEl.srcObject = null;
    }
    this.localVideoEl = el;
    if (el && this.localVideoTrack) {
      el.playsInline = true;
      el.muted = true;
      el.autoplay = true;
      this.localVideoTrack.attach(el);
      void el.play().catch(() => {});
    }
  }

  attachRemoteVideoElement(el: HTMLVideoElement | null): void {
    if (this.remoteVideoEl && this.remoteVideoEl !== el && this.remoteVideoTrack) {
      this.remoteVideoTrack.detach(this.remoteVideoEl);
      this.remoteVideoEl.srcObject = null;
    }
    this.remoteVideoEl = el;
    if (el && this.remoteVideoTrack) {
      el.playsInline = true;
      el.muted = true;
      el.autoplay = true;
      this.remoteVideoTrack.attach(el);
      void el.play().catch(() => {});
    }
  }

  async connect(params: {
    livekitUrl: string;
    token: string;
    deviceId?: string;
    existingMediaStream?: MediaStream | null;
  }): Promise<void> {
    await this.disconnect();
    this.callbacks.onConnectionStateChange?.("connecting");

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: VideoPresets.h720.resolution,
      },
    });
    this.room = room;

    room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
      if (state === ConnectionState.Connected) {
        this.callbacks.onConnectionStateChange?.("connected");
      } else if (
        state === ConnectionState.Reconnecting ||
        state === ConnectionState.SignalReconnecting
      ) {
        this.callbacks.onConnectionStateChange?.("reconnecting");
      } else if (state === ConnectionState.Disconnected) {
        this.callbacks.onConnectionStateChange?.("disconnected");
      }
    });

    room.on(RoomEvent.ParticipantConnected, () => {
      this.callbacks.onPeerPresenceChange?.(room.remoteParticipants.size > 0);
    });

    room.on(RoomEvent.ParticipantDisconnected, () => {
      const hasPeer = room.remoteParticipants.size > 0;
      this.callbacks.onPeerPresenceChange?.(hasPeer);
      if (!hasPeer) {
        this.detachRemoteTrack();
      }
    });

    room.on(
      RoomEvent.TrackSubscribed,
      (
        track: RemoteTrack,
        _publication: RemoteTrackPublication,
        participant: RemoteParticipant,
      ) => {
        if (track.kind !== Track.Kind.Video) return;
        this.detachRemoteTrack();
        this.remoteVideoTrack = track;
        if (this.remoteVideoEl) {
          this.remoteVideoEl.playsInline = true;
          this.remoteVideoEl.muted = true;
          this.remoteVideoEl.autoplay = true;
          track.attach(this.remoteVideoEl);
          void this.remoteVideoEl.play().catch(() => {});
        }
        this.callbacks.onRemoteVideoAttached?.(track, participant);
        this.callbacks.onPeerPresenceChange?.(true);
      },
    );

    room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Video && this.remoteVideoTrack === track) {
        this.detachRemoteTrack();
      }
    });

    try {
      await room.connect(params.livekitUrl, params.token);

      // Periksa apakah peserta lain sudah ada di room saat kita baru bergabung
      if (room.remoteParticipants.size > 0) {
        this.callbacks.onPeerPresenceChange?.(true);
        for (const participant of room.remoteParticipants.values()) {
          for (const pub of participant.videoTrackPublications.values()) {
            if (pub.track && pub.track.kind === Track.Kind.Video) {
              this.remoteVideoTrack = pub.track;
              if (this.remoteVideoEl) {
                this.remoteVideoEl.playsInline = true;
                this.remoteVideoEl.muted = true;
                this.remoteVideoEl.autoplay = true;
                pub.track.attach(this.remoteVideoEl);
                void this.remoteVideoEl.play().catch(() => {});
              }
              this.callbacks.onRemoteVideoAttached?.(pub.track, participant);
            }
          }
        }
      }

      // Publish kamera lokal (video only, tanpa mikrofon)
      const videoTrack = await createLocalVideoTrack({
        deviceId: params.deviceId,
        facingMode: params.deviceId ? undefined : "user",
        resolution: { width: 1280, height: 960, frameRate: 30 },
      });

      this.localVideoTrack = videoTrack;
      await room.localParticipant.publishTrack(videoTrack, {
        simulcast: false,
        videoEncoding: {
          maxBitrate: 1_500_000,
          maxFramerate: 30,
        },
      });

      if (this.localVideoEl) {
        this.localVideoEl.playsInline = true;
        this.localVideoEl.muted = true;
        this.localVideoEl.autoplay = true;
        videoTrack.attach(this.localVideoEl);
        void this.localVideoEl.play().catch(() => {});
      }

      if (videoTrack.mediaStream) {
        this.callbacks.onLocalStreamReady?.(videoTrack.mediaStream);
      }

      this.callbacks.onConnectionStateChange?.("connected");
    } catch (connectErr) {
      await this.disconnect();
      throw connectErr;
    }
  }

  async switchCamera(deviceId: string): Promise<void> {
    if (!this.localVideoTrack) return;
    await this.localVideoTrack.restartTrack({
      deviceId: { exact: deviceId },
      resolution: { width: 1280, height: 960, frameRate: 30 },
    });
    if (this.localVideoEl) {
      this.localVideoTrack.attach(this.localVideoEl);
      void this.localVideoEl.play().catch(() => {});
    }
  }

  private detachRemoteTrack(): void {
    if (this.remoteVideoTrack) {
      this.remoteVideoTrack.detach();
      this.remoteVideoTrack = null;
    }
    if (this.remoteVideoEl) {
      this.remoteVideoEl.srcObject = null;
    }
    this.callbacks.onRemoteVideoDetached?.();
  }

  async disconnect(): Promise<void> {
    this.detachRemoteTrack();

    if (this.localVideoTrack) {
      try {
        this.localVideoTrack.detach();
        this.localVideoTrack.stop();
      } catch {
        // Abaikan bila track sudah berhenti
      }
      this.localVideoTrack = null;
    }

    if (this.localVideoEl) {
      this.localVideoEl.srcObject = null;
    }

    if (this.room) {
      const target = this.room;
      this.room = null;
      try {
        target.removeAllListeners();
        await target.disconnect(true);
      } catch {
        // Abaikan error disconnect saat unmount
      }
    }
  }
}
