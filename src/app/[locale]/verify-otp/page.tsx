"use client"
import { Button, InputOtp } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useProgressRouter as useRouter } from "@/src/hooks/use-progress-router";
import React, { Suspense, useEffect, useState } from "react";
import { authClient } from "@/src/lib/auth-client";
import { getSafeAuthReturnUrl } from "@/src/lib/play-url";
import { toast } from "sonner";

function VerifyOtpPageContent() {
    const [email, setEmail] = useState<string | null>(null);
    const [otp, setOtp] = useState("");
    const router = useRouter();
    const searchParams = useSearchParams();
    const backTo = searchParams.get("backTo");
    const t = useTranslations("VerifyOtp");

    useEffect(() => {
        const storedEmail = localStorage.getItem("otp_email");
        if (!storedEmail) {
            router.push("/signin");
        } else {
            setEmail(storedEmail);
        }
    }, [router]);

    // ...

    const getErrorMessage = (error: { code?: string; message?: string } | null | undefined) => {
        if (!error) return t("errors.generic");

        // Map better-auth error codes to translation keys
        const errorCode = error.code?.toLowerCase() || "";
        const errorMessage = error.message?.toLowerCase() || "";

        if (errorCode.includes("invalid") || errorMessage.includes("invalid") || errorMessage.includes("incorrect")) {
            return t("errors.invalidOtp");
        }
        if (errorCode.includes("expired") || errorMessage.includes("expired")) {
            return t("errors.expiredOtp");
        }
        if (errorCode.includes("too_many") || errorMessage.includes("too many") || errorMessage.includes("rate")) {
            return t("errors.tooManyAttempts");
        }
        if (errorCode.includes("not_found") || errorMessage.includes("not found") || errorMessage.includes("user")) {
            return t("errors.userNotFound");
        }

        return t("errors.generic");
    };

    const mutation = useMutation({
        mutationFn: async () => {
            if (!email || otp.length !== 6) return;
            const res = await authClient.signIn.emailOtp({
                email,
                otp,
            });

            if (res.error) {
                toast.error(getErrorMessage(res.error))
                return
            }

            toast.success(t("successMessage"))
            localStorage.removeItem("otp_email");
            const returnUrl = getSafeAuthReturnUrl(backTo, window.location.origin);
            window.location.assign(returnUrl || "/");
        }
    });

    const handleBackToSignin = () => {
        localStorage.removeItem("otp_email");
        router.push("/signin");
    };

    if (!email) return null;

    return (
        <div className="max-md:h-lvh w-full flex flex-col items-center justify-center">

            <div className="flex flex-col items-center gap-2 w-11/12 sm:w-full max-w-2xl shadow-md bg-background/10 backdrop-saturate-150 p-6 sm:p-12 rounded-md border-2 border-border">
                <div className="flex flex-col items-center gap-2 text-center">
                    <h1 className="text-2xl font-bold">{t("title")}</h1>
                    <p className="text-muted-foreground">
                        {t("description")} <span className="font-semibold text-foreground">{email}</span>
                    </p>
                </div>

                <InputOtp
                    length={6}
                    value={otp}
                    onValueChange={setOtp}
                    errorMessage={otp.length > 0 && otp.length < 6 ? t("invalidCode") : undefined}
                />

                <Button
                    color="primary"
                    isLoading={mutation.isPending}
                    isDisabled={otp.length !== 6}
                    onPress={() => mutation.mutate()}
                    className="w-full max-w-xs"
                >
                    {t("verifyCode")}
                </Button>

                <Button
                    variant="light"
                    onPress={handleBackToSignin}
                    className="text-muted-foreground"
                >
                    {t("backToSignIn")}
                </Button>
            </div>
        </div>
    );
}

export default function VerifyOtpPage() {
    return (
        <Suspense fallback={null}>
            <VerifyOtpPageContent />
        </Suspense>
    );
}
