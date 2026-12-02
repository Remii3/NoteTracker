import { Navigate, useLocation, useParams } from "react-router";

export function LegacyModuleRedirect() {
  const location = useLocation();
  const { legacyModuleSlug } = useParams();
  if (legacyModuleSlug === "m") return <Navigate to="/modules" replace />;
  return (
    <Navigate
      to={`/m${location.pathname}${location.search}${location.hash}`}
      state={location.state}
      replace
    />
  );
}
