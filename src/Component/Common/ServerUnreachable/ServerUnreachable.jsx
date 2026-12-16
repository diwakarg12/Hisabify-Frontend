import { useDispatch } from "react-redux";
import { FaWifi } from "react-icons/fa";
import { checkAuth } from "../../../redux/authSlice";

// Shown instead of a protected page when the first session check couldn't
// reach the server. The session may still be valid, so the user isn't sent to
// /login; Retry runs the check again.
const ServerUnreachable = () => {
  const dispatch = useDispatch();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-6">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-lg border border-gray-200 p-6 text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
          <FaWifi className="w-5 h-5" />
        </div>
        <h1 className="text-lg font-bold text-gray-900">Can't reach Hisabify</h1>
        <p className="mt-2 text-sm text-gray-600">
          Check your internet connection. You are still logged in.
        </p>
        <button
          type="button"
          onClick={() => dispatch(checkAuth())}
          className="mt-5 w-full rounded-xl bg-[#269685] hover:bg-[#1F7A6C] text-white text-sm font-semibold py-2.5 transition-colors"
        >
          Retry
        </button>
      </div>
    </div>
  );
};

export default ServerUnreachable;
