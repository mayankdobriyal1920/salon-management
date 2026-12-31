import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms governing the use of SalonStudio salon management software, subscriptions and billing.",
  alternates: { canonical: "/terms" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms govern your use of SalonStudio, a salon management platform operated for salons and their staff. By creating an account or using the service, you agree to them."
      sections={[
        {
          title: "1. Acceptance of Terms",
          paragraphs: [
            "By registering, subscribing to a plan, or otherwise using SalonStudio, you confirm that you have read, understood, and agreed to these Terms of Service and our Privacy Policy. If you are using the service on behalf of a salon or other organisation, you confirm that you have authority to accept these terms on its behalf.",
          ],
        },
        {
          title: "2. Accounts and Eligibility",
          paragraphs: [
            "You must provide accurate account information and keep it up to date. We verify email addresses with a one-time code during registration. You are responsible for activity that occurs under your account and for keeping your password secure.",
            "A salon account (tenant) is created for your business. Access and roles for staff are managed from within that account.",
          ],
        },
        {
          title: "3. Subscription Plans and Billing",
          paragraphs: [
            "SalonStudio offers a free plan valid for one month with all features unlocked, a Monthly plan at ₹999 with all modules unlocked, and a Yearly plan at ₹9,999 billed yearly with all modules unlocked. A plan must be selected before the dashboard becomes available.",
            "Paid subscriptions are processed by Paddle, our merchant of record. Paddle collects payment and handles sales tax; we do not store your card or bank details. Recurring plans renew automatically until cancelled, and the applicable price is shown at checkout before you confirm.",
          ],
        },
        {
          title: "4. Cancellation and Refunds",
          paragraphs: [
            "You may cancel a recurring subscription at any time. Cancellation takes effect at the end of the current billing period unless otherwise stated by Paddle. Refund requests can be sent to info@salonstudio.space and are handled in line with Paddle's refund policy.",
            "We may suspend or terminate access where required by law, where a payment is not honoured, or where these terms are materially breached.",
          ],
        },
        {
          title: "5. Use of the Service",
          paragraphs: ["You agree to use SalonStudio only for lawful business purposes and not to:"],
          bullets: [
            "upload unlawful, harmful, or infringing content;",
            "attempt to gain unauthorised access to other salons' data or our systems;",
            "interfere with the operation or security of the service; or",
            "resell, sublicense, or commercially exploit the service without permission.",
          ],
        },
        {
          title: "6. Your Data",
          paragraphs: [
            "You remain responsible for the accuracy and lawfulness of the customer, staff, appointment, and billing information you enter. You are responsible for obtaining any consents required to store and process that information.",
          ],
        },
        {
          title: "7. Intellectual Property",
          paragraphs: [
            "SalonStudio and its software, design, and documentation are owned by us or our licensors. You are granted a limited, non-exclusive right to use the service during your subscription. Feedback you provide may be used to improve the product.",
          ],
        },
        {
          title: "8. Third-Party Services",
          paragraphs: [
            "The service uses third parties for payment processing (Paddle), email delivery, and hosting. Their terms and privacy policies apply to the services they provide. We are not responsible for their independent practices.",
          ],
        },
        {
          title: "9. Disclaimers and Limitation of Liability",
          paragraphs: [
            "The service is provided on an \"as is\" basis. To the maximum extent permitted by law, we exclude implied warranties and are not liable for indirect or consequential losses, lost profits, or loss of data. Our aggregate liability is limited to the amounts you paid for the service in the twelve months preceding the claim.",
          ],
        },
        {
          title: "10. Changes to These Terms",
          paragraphs: [
            "We may update these terms as the product evolves. Material changes will be notified in the product or by email, and the effective date above will be revised. Continued use after changes take effect constitutes acceptance.",
          ],
        },
        {
          title: "11. Governing Law",
          paragraphs: [
            "These terms are governed by applicable law without regard to conflict-of-law rules. If a provision is unenforceable, the remaining provisions remain in effect.",
          ],
        },
      ]}
    />
  );
}
