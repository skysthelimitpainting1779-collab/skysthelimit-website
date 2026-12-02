import type { Metadata } from 'next';
import LeadForm from '@/components/LeadForm';

export const metadata: Metadata = {
  title: 'Request a Mobile Wet Abrasive Blasting Quote',
  description: 'Request a written quote for commercial steel surface prep or prep and repainting in the Twin Cities.',
  alternates: { canonical: 'https://www.skysthelimitpaintingllc.com/commercial/blasting-quote' },
};

export default function BlastingQuotePage() {
  return (
    <article className="min-h-[65vh] bg-[#F6F3EB] text-[#071321]">
      <div className="mx-auto grid max-w-[82rem] gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12 lg:py-24">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#0353AB]">Twin Cities commercial steel prep</p>
          <h1 className="proof-display mt-4 text-[clamp(2.9rem,5vw,5rem)] leading-[0.9] tracking-[-0.045em]">Request a blasting quote.</h1>
          <p className="mt-5 max-w-[31rem] text-base leading-7">Tell us what needs prep, where it is, and when you need it done. Include photos, approximate dimensions, and whether you also need primer and repainting.</p>
        </div>
        <LeadForm source="commercial_blasting_quote" defaultMarket="Commercial" defaultProjectType="Wet Abrasive Blasting" theme="ledger" />
      </div>
    </article>
  );
}
