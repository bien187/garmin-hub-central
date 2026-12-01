import { GarminCard } from "@/components/settings/garmin-card";
import { ProfileForm } from "@/components/settings/profile-form";
import { AusruestungForm } from "@/components/settings/ausruestung-form";
import { feature } from "@/config/athlet";
import { LogoutButton } from "@/components/settings/logout-button";

export const metadata = { title: "Einstellungen" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] leading-tight font-medium tracking-tight md:text-[28px]">Einstellungen</h1>
        <LogoutButton />
      </div>
      <GarminCard />
      <ProfileForm />
      {feature("ausruestungEinstellungen") && <AusruestungForm />}
      <p className="text-xs text-muted-foreground">
        Garmin Hub nutzt die inoffizielle Garmin-Connect-API — Nutzung auf
        eigenes Risiko, nur für den persönlichen Account. Details im README.
      </p>
    </div>
  );
}
