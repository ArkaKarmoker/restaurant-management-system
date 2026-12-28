import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Compass, Home, UtensilsCrossed } from "lucide-react";
import { buttonVariants } from "../../components/ui/Button";
import { PageContainer } from "../../components/ui/PageContainer";
import { useAuth } from "../../context/AuthContext";

export const NotFoundPage: React.FC = () => {
  const { pathname } = useLocation();
  const { isAdmin, isStaff } = useAuth();
  const isAdminPath = pathname.startsWith("/admin");

  return (
    <PageContainer maxWidth="4xl" className="py-16 sm:py-24">
      <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 sm:p-12 text-center shadow-sm">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Compass className="h-8 w-8" aria-hidden="true" />
        </div>

        <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-brand-700">
          Error 404
        </span>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
          Page Not Found
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-500">
          The page{" "}
          <code className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700">
            {pathname}
          </code>{" "}
          does not exist or may have been moved.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {isAdminPath && (isAdmin || isStaff) ? (
            <Link
              to={isAdmin ? "/admin" : "/admin/pos"}
              className={buttonVariants({ size: "lg" })}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Admin Console
            </Link>
          ) : (
            <>
              <Link to="/" className={buttonVariants({ size: "lg" })}>
                <Home className="h-4 w-4" aria-hidden="true" />
                Back to Home
              </Link>
              <Link
                to="/menu"
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                Browse Food Menu
              </Link>
            </>
          )}
        </div>
      </div>
    </PageContainer>
  );
};
