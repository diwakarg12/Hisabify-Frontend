//#region imports
import React from "react";
import Loginsignup from "../Component/Pages/LoginSignup/Loginsignup";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import LandingPage from "../Component/Pages/LandingPage/LandingPage";
import ProfilePage from "../Component/Pages/ProfilePage/ProfilePage";
import Dashboard from "../Component/Pages/Dashboard/Dashboard";
import TeamList from "../Component/Pages/ExpenseListPage/TeamList";
import ExpenseContainer from "../Component/Pages/ExpenseListPage/ExpenseContainer";
import LendBorrowContainer from "../Component/Pages/LendBorrowPage/LendBorrowContainer";
import WithAuthRoutes from "../helpers/withAuthRoutes";
import Contact from "../Component/Pages/Contact/Contact";
import Setting from "../Component/Pages/Setting/Setting";
import NotFound from "../Component/NotFound";
import Home from "../Component/Pages/Home/Home";
import ResetPassword from "../Component/Common/ResetPassword/ResetPassword";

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
  React.useEffect(() => {
    // Anything in here is fired on component mount.
    return () => {
      // Anything in here is fired on component unmount.
    };
  }, []);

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
          <div className="min-h-screen flex items-center justify-center bg-gray-100" aria-label="Loading">
            <div className="w-8 h-8 rounded-full border-4 border-[#269685]/30 border-t-[#269685] animate-spin" />
          </div>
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
      <Routes>
        {routes.map((props) => (
          <Route key={props.path} path={props.path} element={props.element} />
        ))}
      </Routes>
    </BrowserRouter>
  );
  //#endregion
};
//#endregion

//#region Component export
export default RoutesConfig;
//#endregion
