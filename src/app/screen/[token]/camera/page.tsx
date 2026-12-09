import type { Metadata } from "next";
import { CameraScreen } from "../camera-screen";

export const metadata: Metadata = { title: "ReedArk camera", robots: { index: false, follow: false } };

// For a service held on Zoom, Google Meet or Teams: this computer's camera,
// full screen, with the verses and lyrics over it as the livestream lower
// third (Design → Livestream) when they go live. Presented in the meeting as
// a window, it keeps the preacher's face on screen all the time.
export default async function CameraOutputPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CameraScreen token={token} />;
}
