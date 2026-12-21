import { Suspense, lazy, useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Router, Route, Switch, useLocation } from "wouter";
import { initGA, trackPageView } from "@/lib/analytics";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import EmergencyFloat from "@/components/EmergencyFloat";

import HomePage from "@/pages/HomePage";

const RateCalculatorPage = lazy(() => import("@/pages/RateCalculatorPage"));
const RoadsideAssistancePage = lazy(() => import("@/pages/RoadsideAssistancePage"));
const EmergencyTowingPage = lazy(() => import("@/pages/EmergencyTowingPage"));
const AboutPage = lazy(() => import("@/pages/AboutPage"));
const ServicesPage = lazy(() => import("@/pages/ServicesPage"));
const FleetPage = lazy(() => import("@/pages/FleetPage"));
const CoverageAreaPage = lazy(() => import("@/pages/CoverageAreaPage"));
const FAQPage = lazy(() => import("@/pages/FAQPage"));
const ContactPage = lazy(() => import("@/pages/ContactPage"));
const EvTowingPage = lazy(() => import("@/pages/EvTowingPage"));
const CommercialTowingPage = lazy(() => import("@/pages/CommercialTowingPage"));
const SalineCountyPage = lazy(() => import("@/pages/SalineCountyPage"));
const LittleRockPage = lazy(() => import("@/pages/LittleRockPage"));
const PrivacyPolicyPage = lazy(() => import("@/pages/PrivacyPolicyPage"));
const TermsAndConditionsPage = lazy(() => import("@/pages/TermsAndConditionsPage"));

// Component to track page views
function PageTracker() {
  const [location] = useLocation();

  useEffect(() => {
    // Scroll to top on route change (unless hash link)
    if (!window.location.hash) {
      window.scrollTo(0, 0);
    }
    trackPageView(location);
  }, [location]);

  return null;
}

function App() {
  // Initialize Google Analytics on app load
  useEffect(() => {
    initGA();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router>
          <PageTracker />
          <div className="min-h-screen flex flex-col bg-background text-foreground">
            <Header />
            <main className="flex-1">
              <Suspense
                fallback={
                  <div className="min-h-[60vh] flex items-center justify-center text-sm text-muted-foreground">
                    Loading...
                  </div>
                }
              >
                <Switch>
                  <Route path="/" component={HomePage} />
                  <Route path="/rate-calculator" component={RateCalculatorPage} />
                  <Route path="/roadside-assistance" component={RoadsideAssistancePage} />
                  <Route path="/emergency-towing" component={EmergencyTowingPage} />
                  
                  {/* Specific crawlable service endpoints */}
                  <Route path="/services" component={ServicesPage} />
                  <Route path="/services/ev-towing" component={EvTowingPage} />
                  <Route path="/ev-towing" component={EvTowingPage} />
                  <Route path="/services/commercial-towing" component={CommercialTowingPage} />
                  <Route path="/commercial-towing" component={CommercialTowingPage} />

                  {/* Specific crawlable coverage endpoints */}
                  <Route path="/coverage" component={CoverageAreaPage} />
                  <Route path="/coverage/saline-county" component={SalineCountyPage} />
                  <Route path="/coverage/benton-bryant" component={SalineCountyPage} />
                  <Route path="/coverage/little-rock" component={LittleRockPage} />
                  <Route path="/coverage/pulaski-county" component={LittleRockPage} />

                  {/* Core pages */}
                  <Route path="/fleet" component={FleetPage} />
                  <Route path="/about" component={AboutPage} />
                  <Route path="/faq" component={FAQPage} />
                  <Route path="/contact" component={ContactPage} />

                  {/* Legal pages */}
                  <Route path="/privacy-policy" component={PrivacyPolicyPage} />
                  <Route path="/privacy" component={PrivacyPolicyPage} />
                  <Route path="/terms-and-conditions" component={TermsAndConditionsPage} />
                  <Route path="/terms" component={TermsAndConditionsPage} />

                  {/* Default route - redirect to home */}
                  <Route component={HomePage} />
                </Switch>
              </Suspense>
            </main>
            <Footer />
            <EmergencyFloat />
          </div>
        </Router>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
