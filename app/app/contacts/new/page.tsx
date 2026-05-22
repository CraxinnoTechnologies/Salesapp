import { ContactForm } from "../contact-form";

export default function NewContactPage(): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">New contact</h1>
      <ContactForm />
    </div>
  );
}
