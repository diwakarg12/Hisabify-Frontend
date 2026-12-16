import { useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import SkeletonLoader from "../Component/Common/SkeletonLoader/SkeletonLoader";
import ServerUnreachable from "../Component/Common/ServerUnreachable/ServerUnreachable";

// Waits only for the first session check (sessionStatus), never for a form
// action, so saving the profile doesn't unmount the page.
const WithAuthRoutes = ({ children }) => {
  const { isAuthenticated, sessionStatus } = useSelector((store) => store.auth);

  if (sessionStatus === "checking") return <SkeletonLoader />;
  if (sessionStatus === "offline") return <ServerUnreachable />;

  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

export default WithAuthRoutes;
