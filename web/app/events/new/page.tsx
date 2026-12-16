import { EventForm } from "../EventForm";

export default function NewEventPage() {
  return (
    <>
      <h1>出来事を手動で追加</h1>
      <EventForm returnTo="/?status=draft" />
    </>
  );
}
