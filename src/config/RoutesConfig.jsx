//#region imports
import React, { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import WithAuthRoutes from "../helpers/withAuthRoutes";
import { lazyWithRetry, prefetch } from "../helpers/lazyPage";
import ChunkErrorBoundary from "../Component/Common/Lazy/ChunkErrorBoundary";
import { PageSpinner } from "../Component/Common/Lazy/Spinner";
import useRealtime from "../realtime/useRealtime";

// Every page is its own chunk, loaded when first opened (#9).
const loadLandingPage = () => import("../Component/Pages/LandingPage/LandingPage");
const loadDashboard = () => import("../Component/Pages/Dashboard/Dashboard");
const Loginsignup = lazyWithRetry(() => import("../Component/Pages/LoginSignup/Loginsignup"));
const LandingPage = lazyWithRetry(loadLandingPage);
const ProfilePage = lazyWithRetry(() => import("../Component/Pages/ProfilePage/ProfilePage"));
const Dashboard = lazyWithRetry(loadDashboard);
const TeamList = lazyWithRetry(() => import("../Component/Pages/ExpenseListPage/TeamList"));
const ExpenseContainer = lazyWithRetry(() => import("../Component/Pages/ExpenseListPage/ExpenseContainer"));
const LendBorrowContainer = lazyWithRetry(() => import("../Component/Pages/LendBorrowPage/LendBorrowContainer"));
const Contact = lazyWithRetry(() => import("../Component/Pages/Contact/Contact"));
const Setting = lazyWithRetry(() => import("../Component/Pages/Setting/Setting"));
const ExportPrint = lazyWithRetry(() => import("../Component/Pages/ExportPrint/ExportPrint"));
const NotFound = lazyWithRetry(() => import("../Component/NotFound"));
const Home = lazyWithRetry(() => import("../Component/Pages/Home/Home"));
const ResetPassword = lazyWithRetry(() => import("../Component/Common/ResetPassword/ResetPassword"));

//#endregion

//#region Component make Styles
//#endregion

//#region Function Component
const RoutesConfig = () => {
  //#region Component states
  const isAuthenticated = useSelector((store) => store.auth.isAuthenticated);
  // The login form waits for the first session check, so a logged-in user is
  // redirected to the dashboard without the form flashing first.
  const sessionChecking = useSelector((store) => store.auth.sessionStatus === "checking");
  //#endregion

  //#region Component hooks
  // Live updates while logged in (#13); does nothing when not set up.
  useRealtime();

  // Once logged in, fetch the app shell and the Dashboard while the browser
  // is idle, so opening them doesn't wait for a download.
  React.useEffect(() => {
    if (isAuthenticated) prefetch(loadLandingPage, loadDashboard);
  }, [isAuthenticated]);

  React.useEffect(() => {
    // Anything in here is fired on component update.
  });
  //#endregion

  //#region Component use Styles
  //#endregion

  //#region Component validation methods
  //#endregion

  //#region Component Api methods
  //#endregion

  //#region Component feature methods
  //#endregion

  //#region Component JSX.members
  const routes = [
    {
      path: "/",
      element: <Home />,
    },
    {
      path: "/login",
      element:
        sessionChecking ? (
          <PageSpinner fullScreen />
        ) : isAuthenticated ? (
          <Navigate to={"/dashboard"} replace />
        ) : (
          <Loginsignup />
        ),
    },
    {
      path: "/reset-password",
      element: <ResetPassword />,
    },
    {
      path: "/profile",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <ProfilePage />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "/dashboard",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <Dashboard />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "/group-expense/:groupId",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <ExpenseContainer />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "/teamlist",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <TeamList />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "/myexpense",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <ExpenseContainer />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "/lend-borrow",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <LendBorrowContainer />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "/setting",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <Setting />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      // Printable export (#12): no app header or menu.
      path: "/export/print",
      element: (
        <WithAuthRoutes>
          <ExportPrint />
        </WithAuthRoutes>
      ),
    },
    {
      path: "/contact",
      element: (
        <WithAuthRoutes>
          <LandingPage>
            <Contact />
          </LandingPage>
        </WithAuthRoutes>
      ),
    },
    {
      path: "*",
      element: <NotFound />,
    },
  ];
  //#endregion

  //#region Component renders
  return (
    <BrowserRouter>
      <ChunkErrorBoundary>
        <Suspense fallback={<PageSpinner fullScreen />}>
          <Routes>
            {routes.map((props) => (
              <Route key={props.path} path={props.path} element={props.element} />
            ))}
          </Routes>
        </Suspense>
      </ChunkErrorBoundary>
    </BrowserRouter>
  );
  //#endregion
};
//#endregion

//#region Component export
export default RoutesConfig;
//#endregion
