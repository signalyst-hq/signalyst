import { GoogleReconnectBanner } from "@/components/google-reconnect";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <GoogleReconnectBanner projectId={id} />
      {children}
    </>
  );
}
