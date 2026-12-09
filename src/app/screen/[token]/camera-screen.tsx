"use client";

import { Camera, LoaderCircle, Maximize, Minimize } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { OutputScreen } from "./output";

// The camera output (/screen/<address>/camera): this computer's camera,
// full screen, with the lower-third output over it (see-through, so the
// camera shows around the words). Scripture and lyrics only: a slide would
// cover the face. The camera picker shows while the mouse moves and hides by
// itself, so the people on the call never see it.

const CAMERA_KEY = "reedark.camera";
const HIDE_AFTER_MS = 3000;

export function CameraScreen({ token }: { token: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState<string>(() => {
    try {
      return localStorage.getItem(CAMERA_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [state, setState] = useState<"starting" | "on" | "blocked" | "none">("starting");
  const [bar, setBar] = useState(true);
  // Full screen: no browser bar, for the Zoom and Teams apps, which share a whole window.
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  // A double-click anywhere does the same.
  useEffect(() => {
    const dbl = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
    window.addEventListener("dblclick", dbl);
    return () => window.removeEventListener("dblclick", dbl);
  }, []);

  const open = useCallback(async (id: string) => {
    setState("starting");
    const old = video.current?.srcObject as MediaStream | null;
    old?.getTracks().forEach((t) => t.stop());
    const ask = (which: string) =>
      navigator.mediaDevices.getUserMedia({
        video: { deviceId: which ? { exact: which } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
    const gone = (e: unknown) => e instanceof DOMException && (e.name === "NotFoundError" || e.name === "OverconstrainedError");
    try {
      // The camera chosen before; gone (unplugged), the default one.
      const stream = await ask(id).catch((e: unknown) => (id && gone(e) ? ask("") : Promise.reject(e)));
      if (video.current) video.current.srcObject = stream;
      setState("on");
      // With permission, the cameras' names.
      const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
      setCameras(all);
      const now = stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (now) setCameraId(now);
    } catch (e) {
      setState(gone(e) ? "none" : "blocked");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the camera opens once the page is up
    void open(cameraId);
    const v = video.current;
    return () => (v?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opened once; a choice opens it again
  }, []);

  // The bar: shown while the mouse moves over the window, hidden after a moment.
  useEffect(() => {
    let timer = setTimeout(() => setBar(false), HIDE_AFTER_MS + 2000);
    const show = () => {
      setBar(true);
      clearTimeout(timer);
      timer = setTimeout(() => setBar(false), HIDE_AFTER_MS);
    };
    window.addEventListener("pointermove", show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", show);
    };
  }, []);

  const choose = (id: string) => {
    setCameraId(id);
    try {
      localStorage.setItem(CAMERA_KEY, id);
    } catch {}
    void open(id);
  };

  return (
    <>
      <video ref={video} autoPlay muted playsInline className="fixed inset-0 h-full w-full bg-black object-cover" />
      <OutputScreen token={token} layout="lower" noSlides />

      {state !== "on" && (
        <div className="fixed inset-0 grid place-items-center bg-black font-sans text-white">
          <div className="max-w-sm px-6 text-center">
            {state === "starting" ? (
              <LoaderCircle size={28} className="mx-auto animate-spin text-white/60" />
            ) : (
              <>
                <Camera size={32} className="mx-auto text-white/70" />
                <p className="mt-3 text-lg font-semibold">{state === "none" ? "No camera found" : "Allow the camera"}</p>
                <p className="mt-1 text-sm text-white/60">
                  {state === "none" ? "Plug in a camera, then try again." : "This page shows the camera with the verses over it. Allow it from the address bar, then try again."}
                </p>
                <button type="button" onClick={() => void open(cameraId)} className="mt-4 cursor-pointer rounded-full bg-white px-5 py-2 text-sm font-semibold text-black">
                  Try again
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* The camera picker: only while the mouse moves here, so the meeting doesn't see it. */}
      <div
        className={`fixed top-4 left-4 flex max-w-[calc(100vw-2rem)] cursor-auto items-center gap-3 rounded-2xl bg-black/75 px-4 py-3 font-sans text-white shadow-lg ring-1 ring-white/15 backdrop-blur transition-opacity duration-300 ${bar ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <Camera size={18} className="shrink-0 text-white/70" />
        {cameras.length > 1 ? (
          <select
            aria-label="Camera"
            value={cameraId}
            onChange={(e) => choose(e.target.value)}
            className="max-w-64 cursor-pointer rounded-lg bg-white/10 px-2 py-1.5 text-sm outline-none"
          >
            {cameras.map((c, i) => (
              <option key={c.deviceId} value={c.deviceId} className="text-black">
                {c.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-sm">{cameras[0]?.label || "Camera"}</span>
        )}
        <button type="button" onClick={toggleFull} className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-sm hover:bg-white/20">
          {full ? <Minimize size={14} /> : <Maximize size={14} />} {full ? "Leave full screen" : "Full screen"}
        </button>
        <span className="hidden text-xs leading-snug text-white/60 lg:block">Share this tab in the meeting. This bar hides by itself.</span>
      </div>
    </>
  );
}
