import { notFound } from "next/navigation";
import { EventForm } from "../EventForm";
import { db, type WorldEventRow } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { id } = await params;
  const { returnTo } = await searchParams;
  const { data } = await db().from("world_events").select("*").eq("id", id).maybeSingle<WorldEventRow>();
  if (!data) notFound();

  return (
    <>
      <h1>出来事を確認・修正</h1>
      <EventForm event={data} returnTo={returnTo?.startsWith("/") ? returnTo : "/"} />
    </>
  );
}
