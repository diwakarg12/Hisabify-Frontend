import RoutesConfig from "./config/RoutesConfig";
import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { checkAuth } from "./redux/authSlice";
import { GlobalLoaderProvider } from "./Component/Common/Loader/GlobalLoaderContext";
import { ConfirmDialogProvider } from "./Component/Common/Modal/ConfirmDialogContext";
import PWAInstallPrompt from "./Component/Common/PWA/PWAInstallPrompt";
import UpdatePrompt from "./Component/Common/PWA/UpdatePrompt";
import OfflineBar from "./Component/Common/PWA/OfflineBar";

const AppInitializer = ({ children }) => {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(checkAuth());
  }, [dispatch]);

  return children;
};

function App() {
  return (
    <GlobalLoaderProvider>
      <ConfirmDialogProvider>
        <div className="flex flex-col bg-[var(--bg-page)]">
          <AppInitializer>
            <RoutesConfig />
            <PWAInstallPrompt />
            <UpdatePrompt />
            <OfflineBar />
          </AppInitializer>
        </div>
      </ConfirmDialogProvider>
    </GlobalLoaderProvider>
  );
}

export default App;
