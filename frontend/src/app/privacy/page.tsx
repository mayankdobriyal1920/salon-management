import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How SalonStudio collects, uses, stores and protects your salon and account information.",
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="This policy explains what information SalonStudio collects, why we use it, and the choices available to you. It applies to our website, application, and related services."
      sections={[
        {
          title: "1. Information We Collect",
          paragraphs: [
            "When you register and set up a salon, we collect your name, email address, salon name and profile details, business address and contact information, working hours, services, staff counts, and preferences you choose such as currency and invoice prefix.",
            "We also collect account data such as password hashes, verification status, role, login timestamps, and subscription information including the plan, billing period, payment status, and Paddle transaction or subscription identifiers.",
          ],
        },
        {
          title: "2. How We Use Information",
          paragraphs: ["We use your information to:"],
          bullets: [
            "create and administer your account and salon workspace;",
            "verify your email address and deliver transactional messages;",
            "provide and secure dashboard, appointment, billing, and staff features;",
            "process subscriptions, confirm payments, and manage renewals or cancellations; and",
            "respond to support requests and improve the service.",
          ],
        },
        {
          title: "3. Payments and Billing",
          paragraphs: [
            "Paid plans are processed by Paddle, our merchant of record. Payment details are entered directly into Paddle Checkout; we do not receive or store full card or bank details. We receive limited transaction data such as the amount paid, currency, transaction ID, subscription status, and billing period so we can provision your plan.",
          ],
        },
        {
          title: "4. Sharing and Disclosure",
          paragraphs: [
            "We share information only with service providers necessary to run SalonStudio — payment processing (Paddle), transactional email delivery, cloud hosting, and database infrastructure — and when required by law. We do not sell personal information.",
          ],
        },
        {
          title: "5. Data Retention",
          paragraphs: [
            "We keep account and salon data while your account is active and for a reasonable period afterwards for legal, accounting, and dispute-resolution purposes. You may request deletion by contacting us, subject to legal retention requirements.",
          ],
        },
        {
          title: "6. Security",
          paragraphs: [
            "We use passwords stored as hashes, scoped access tokens, HTTPS transport, and database access controls. No system is completely secure, so we encourage strong, unique passwords and prompt reporting of suspected unauthorised access.",
          ],
        },
        {
          title: "7. Your Rights and Choices",
          paragraphs: [
            "Depending on where you live, you may have rights to access, correct, export, or delete personal information, and to object to certain processing. Send requests to info@salonstudio.space. We may need to verify your identity before acting.",
          ],
        },
        {
          title: "8. Cookies and Local Storage",
          paragraphs: [
            "We use browser local storage to keep your sign-in session on this device. We do not use advertising cookies. You can clear local storage in your browser at any time, which will sign you out.",
          ],
        },
        {
          title: "9. Children's Privacy",
          paragraphs: [
            "SalonStudio is a business tool intended for adults. We do not knowingly collect personal information from children.",
          ],
        },
        {
          title: "10. Changes to This Policy",
          paragraphs: [
            "We may update this policy as our practices or the product change. The effective date above will be revised, and we will notify you of material changes where appropriate.",
          ],
        },
      ]}
    />
  );
}
