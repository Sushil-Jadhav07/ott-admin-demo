import { lazy, Suspense, useEffect } from "react";
import { Link, Route, Routes, useParams } from "react-router-dom";
import { Providers } from "@/components/Providers";
import { Shell, firstAllowed } from "@/components/Shell";
import { ErrorState, Skeleton, buttonClass } from "@/ui";
import { useStaff } from "@/lib/client";

const ContentList = lazy(() => import("@/components/ContentList").then((m) => ({ default: m.ContentList })));
const Creators = lazy(() => import("@/components/Creators").then((m) => ({ default: m.Creators })));
const LiveAdmin = lazy(() => import("@/components/Creators").then((m) => ({ default: m.LiveAdmin })));
const HomeBuilder = lazy(() => import("@/components/HomeBuilder").then((m) => ({ default: m.HomeBuilder })));
const MediaLibrary = lazy(() => import("@/components/MediaLibrary").then((m) => ({ default: m.MediaLibrary })));
const Moderation = lazy(() => import("@/components/Moderation").then((m) => ({ default: m.Moderation })));
const Pricing = lazy(() => import("@/components/Pricing").then((m) => ({ default: m.Pricing })));
const Transactions = lazy(() => import("@/components/Pricing").then((m) => ({ default: m.Transactions })));
const Rewards = lazy(() => import("@/components/Rewards").then((m) => ({ default: m.Rewards })));
const Settings = lazy(() => import("@/components/Settings").then((m) => ({ default: m.Settings })));
const Support = lazy(() => import("@/components/Support").then((m) => ({ default: m.Support })));
const TitleEditor = lazy(() => import("@/components/TitleEditor").then((m) => ({ default: m.TitleEditor })));
const Access = lazy(() => import("@/components/Users").then((m) => ({ default: m.Access })));
const Users = lazy(() => import("@/components/Users").then((m) => ({ default: m.Users })));
const Login = lazy(() => import("@/pages/Login"));
const Overview = lazy(() => import("@/pages/Overview"));

/** Sets the tab title: "<page> | IMAXX Admin", or plain "IMAXX Admin" when no page title is given. */
function Page({ title, children }) {
  useEffect(() => { document.title = title ? `${title} | IMAXX Admin` : "IMAXX Admin"; }, [title]);
  return children;
}
const page = (title, el) => <Page title={title}>{el}</Page>;

function EditTitle() {
  const { id } = useParams();
  return <TitleEditor key={id} id={id} />;
}

function NotFound() {
  const { me } = useStaff();
  return (
    <Page title="Page not found">
      <div className="mx-auto max-w-lg py-16">
        <ErrorState title="Page not found" message="This page does not exist in the admin dashboard." />
        <Link to={me ? firstAllowed(me.permissions) : "/"} className={buttonClass("secondary", "md", "mt-4")}>Back to the dashboard</Link>
      </div>
    </Page>
  );
}

export function App() {
  return (
    <Providers>
      <Shell>
        <Suspense fallback={<Skeleton className="h-72" />}>
        <Routes>
          <Route path="/" element={page(null, <Overview />)} />
          <Route path="/login" element={page(null, <Login />)} />
          <Route path="/content" element={page("Catalogue", <ContentList />)} />
          <Route path="/content/:id" element={page("Edit title", <EditTitle />)} />
          <Route path="/media" element={page("Media library", <MediaLibrary />)} />
          <Route path="/home-builder" element={page("Home page builder", <HomeBuilder />)} />
          <Route path="/moderation" element={page("Moderation", <Moderation />)} />
          <Route path="/creators" element={page("Creators", <Creators />)} />
          <Route path="/live" element={page("Live", <LiveAdmin />)} />
          <Route path="/users" element={page("Users", <Users />)} />
          <Route path="/access" element={page("Access", <Access />)} />
          <Route path="/pricing" element={page("Pricing", <Pricing />)} />
          <Route path="/transactions" element={page("Transactions", <Transactions />)} />
          <Route path="/rewards" element={page("Rewards", <Rewards />)} />
          <Route path="/support" element={page("Support", <Support />)} />
          <Route path="/settings" element={page("Settings", <Settings />)} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </Shell>
    </Providers>
  );
}
