import Navbar from "@/components/Navbar";

export default function LegalDocument({ title, introduction, sections }) {
  return (
    <main className="min-h-screen bg-[#fffdf9] text-[#24302b]">
      <Navbar />
      <article className="mx-auto max-w-4xl px-5 pb-20 pt-32 sm:px-8 lg:pt-36">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9b804b]">
          Mehmaan Easy · Policies
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">
          {title}
        </h1>
        <p className="mt-3 text-sm text-[#758078]">Effective date: 5 December 2026</p>
        <p className="mt-6 max-w-3xl text-base leading-7 text-[#59665f]">{introduction}</p>

        <div className="mt-10 space-y-8">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-xl font-semibold text-[#173b36]">{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="mt-3 text-sm leading-7 text-[#59665f]">
                  {paragraph}
                </p>
              ))}
              {section.items && (
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-[#59665f]">
                  {section.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </section>
          ))}
        </div>

        <aside className="mt-10 rounded-2xl border border-[#ead9b9] bg-[#fff9eb] p-5 text-sm leading-6 text-[#705a31]">
          <h2 className="font-semibold">Operator and grievance contact details</h2>
          <p className="mt-2">
            Mehmaan Easy is operated by Arpit Richhariya, based in Goa, India. Arpit Richhariya is the
            grievance contact. For support, privacy requests, or grievances, email{" "}
            <a className="font-semibold underline" href="mailto:info.mehmaneasy@gmail.com">
              info.mehmaneasy@gmail.com
            </a>{" "}
            or call{" "}
            <a className="font-semibold underline" href="tel:+917000326500">
              +91 7000326500
            </a>.
          </p>
          <p className="mt-2">
            A full postal or registered business address has not been provided. Goa, India is the only
            location information available; the operator should add the complete address before
            treating this as a complete legal disclosure.
          </p>
        </aside>
      </article>
    </main>
  );
}
