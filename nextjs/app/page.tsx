import Header from "@/components/Header";
import Hero from "@/components/Hero";
import KingdomCollection from "@/components/KingdomCollection";
// ChristmasPanel removed on client request (James, 2026-10-29) —
// all sales are routed through Kickstarter until further notice.
import Features from "@/components/Features";
import Story from "@/components/Story";
import Showcase from "@/components/Showcase";
import Video from "@/components/Video";
import BecomeKingdom from "@/components/BecomeKingdom";
import SponsorshipBand from "@/components/SponsorshipBand";
import Tiers from "@/components/Tiers";
import Countdown from "@/components/Countdown";
import DonateSection from "@/components/DonateSection";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import SmoothScroll from "@/components/SmoothScroll";
import GiveawayBand from "@/components/GiveawayBand";
import { flag } from "@/lib/feature-flags";
import ContestBand from "@/components/ContestBand";
import ContestRibbon from "@/components/ContestRibbon";
import PlayGamesBand from "@/components/PlayGamesBand";
import AllBoardsBand from "@/components/AllBoardsBand";
import CreateAndEarnBand from "@/components/CreateAndEarnBand";
import CompanyBand from "@/components/CompanyBand";

// Section order (commerce-forward):
// Hero → Contests → All 13 boards → Collection → Features & Story → Seven-in-one
// Showcase → Video → Join the Kingdom (affiliate/wholesale/donate) →
// Kickstarter chapter + signup → Countdown → Contact.
export default function Home() {
  return (
    <>
      <SmoothScroll />
      <Header />
      {/* Visible before any scrolling, including on a phone where the
          hero fills the first screen. */}
      <ContestRibbon />
      <Hero />
      {/* Contests sit directly under the hero so a visitor sees both of
          them the moment the site opens (owner instruction). */}
      <ContestBand />
      {/* Switched off while the two contests run — the flag lives in
          lib/feature-flags.ts. The component and every entry it ever
          collected are untouched; /sweepstakes still resolves. */}
      {flag("giveawayVisible") && <GiveawayBand />}
      {/* Every board in the catalog, so the home page shows the whole
          collection rather than the four reward tiers (owner
          instruction). Directly after the contests, because Contest #1
          asks the visitor to pick one of these. */}
      <AllBoardsBand />
      <PlayGamesBand />
      <CreateAndEarnBand />
      <KingdomCollection />
      {/* ChristmasPanel removed — Kickstarter-only mode (James, 2026-10-29) */}
      <Features />
      <Story />
      <CompanyBand />
      <Showcase />
      <Video />
      <BecomeKingdom />
      <SponsorshipBand />
      <Tiers />
      <Countdown />
      <DonateSection />
      <Contact />
      <Footer />
    </>
  );
}
