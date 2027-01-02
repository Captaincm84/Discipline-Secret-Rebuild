import {TrackerAccessProvider} from "@/lib/tracker-access";
import {DailyTrackerPage} from "@/components/todo/DailyTrackerPage";
import { DemoProvider } from "@/lib/demo";
import { AccountWorkspaceProvider } from "@/lib/account-workspace";
import { TradingSimulatorPage } from "@/components/trading/TradingSimulatorPage";
import { RelaxingExercise } from "@/components/relaxing/RelaxingExercise";
import React from "react";
import {GoogleAnalytics} from "@/components/GoogleAnalytics";
import { createRoot } from "react-dom/client";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { Journal } from "@/components/journal/Journal";
import { AIAnalysisPage } from "@/components/journal/AIAnalysis";
import { Analytics } from "@/components/analytics/Analytics";
import {Watchlist} from "@/components/watchlist/Watchlist";
import { TradingViewCharts } from "@/components/tradingview/TradingViewCharts";

import { News } from "@/components/news/News";
import { TaskAlarms } from "@/components/todo/TaskAlarms";
import { Membership } from "@/components/membership/Membership";
import { Tutorials } from "@/components/tutorials/Tutorials";
import { EBookStore } from "@/components/ebooks/EBookStore";
import { Blog } from "@/components/blog/Blog";
import { Settings } from "@/components/settings/Settings";
import { HelpSupport } from "@/components/help/HelpSupport";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { AccessProvider } from "@/components/access/AccessContext";
import { AuthGate } from "@/components/auth/AuthGate";
import { JournalReportProvider } from "@/lib/journal-report";
import "./styles.css";
import "./interface-refinements.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><GoogleAnalytics/>
    <DemoProvider><AccessProvider><TrackerAccessProvider><AuthGate><AccountWorkspaceProvider><JournalReportProvider><TaskAlarms/><Dashboard renderPage={(page, navigate) => page === "Papertrading" ? <TradingSimulatorPage /> : page === "AI Analysis" ? <AIAnalysisPage onUpgrade={()=>navigate("Membership")} onOpenJournal={()=>navigate("Journal")} /> : page === "Mind Reset" ? <RelaxingExercise /> : page === "Journal" ? <Journal onNavigate={navigate} /> : page === "Analytics" ? <Analytics onMembership={() => navigate("Membership")} onOpenJournal={() => navigate("Journal")} /> : page === "News" ? <News /> : page === "Charts" ? <TradingViewCharts /> : page === "Watchlist" ? <Watchlist/> : page === "Daily Tracker" ? <DailyTrackerPage onUpgrade={()=>navigate("Membership")} onClose={()=>navigate("Dashboard")} /> : page === "Membership" ? <Membership /> : page === "Tutorials" ? <Tutorials /> : page === "E-Book Store" ? <EBookStore /> : page === "Blog" ? <Blog /> : page === "Settings" ? <Settings onNavigate={navigate} /> : page === "Admin Dashboard" ? <AdminPanel /> : <HelpSupport onMembership={() => navigate("Membership")} />} /></JournalReportProvider></AccountWorkspaceProvider></AuthGate></TrackerAccessProvider></AccessProvider></DemoProvider>
  </React.StrictMode>,
);
