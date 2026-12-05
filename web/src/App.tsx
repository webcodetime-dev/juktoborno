import { lazy, Suspense } from "react";
import { Footer, Header } from "./components";
import { useRoute } from "./router";
import { Privacy, Terms } from "./legal";
import { About, Contact, Donate, Home, Login, MemberDetail, Members, NotFound, ProgramDetail, Programs, Settings, StoryPage, Upcoming, Verify } from "./pages";

const InvitePage = lazy(() => import("./invite"));
const GuidePage = lazy(() => import("./guide"));

export default function App() {
  const { page, slug } = useRoute();
  if (page === "invite") return <Suspense fallback={null}><InvitePage token={slug} /></Suspense>;
  if (page === "guide") return <Suspense fallback={null}><GuidePage /></Suspense>;
  let view;
  switch (page) {
    case "about": view = <About />; break;
    case "programs": view = <Programs />; break;
    case "program": view = <ProgramDetail slug={slug} />; break;
    case "members": view = <Members />; break;
    case "member": view = <MemberDetail slug={slug} />; break;
    case "upcoming": view = <Upcoming />; break;
    case "donate": view = <Donate />; break;
    case "contact": view = <Contact />; break;
    case "verify": view = <Verify />; break;
    case "join": view = <Contact focusJoin />; break;
    case "settings": view = <Settings />; break;
    case "login": view = <Login />; break;
    case "story": view = <StoryPage id={slug} />; break;
    case "privacy": view = <Privacy />; break;
    case "terms": view = <Terms />; break;
    case "home": view = <Home />; break;
    default: view = <NotFound />;
  }
  return (
    <>
      <Header page={page} />
      <main key={page + slug}>{view}</main>
      <Footer />
    </>
  );
}
