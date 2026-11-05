import { SettingsPresence } from "./presence";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SettingsPresence />
      {children}
    </>
  );
}
