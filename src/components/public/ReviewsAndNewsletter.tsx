import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquareQuote,
  Send,
  Star,
  UserMinus,
} from 'lucide-react';
import { formatTimestamp } from '../../lib/constants';
import {
  submitCustomerReview,
  subscribeApprovedReviews,
  subscribeNewsletter,
  unsubscribeNewsletter,
} from '../../lib/dataService';
import type { CustomerReview } from '../../types';

const StarRow: React.FC<{ value: number; size?: number }> = ({ value, size = 15 }) => (
  <div className="flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <Star
        key={star}
        size={size}
        className={star <= value ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-[#380808]/20'}
      />
    ))}
  </div>
);

export const ReviewsAndNewsletter: React.FC = () => {
  // Live approved reviews
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);

  // Review form state
  const [reviewerName, setReviewerName] = useState('');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');
  const [reviewErr, setReviewErr] = useState('');

  // Newsletter state
  const [mode, setMode] = useState<'subscribe' | 'unsubscribe'>('subscribe');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [newsBusy, setNewsBusy] = useState(false);
  const [newsMsg, setNewsMsg] = useState('');
  const [newsErr, setNewsErr] = useState('');

  useEffect(() => {
    const unsub = subscribeApprovedReviews((data) => {
      setReviews(data);
      setLoadingReviews(false);
    });
    return () => unsub();
  }, []);

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
      : null;

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReviewMsg('');
    setReviewErr('');
    setReviewBusy(true);
    try {
      const res = await submitCustomerReview({
        reviewerName: reviewerName.trim(),
        rating,
        reviewText: reviewText.trim(),
      });
      setReviewMsg(res.message);
      setReviewerName('');
      setRating(5);
      setReviewText('');
    } catch (err) {
      setReviewErr(err instanceof Error ? err.message : 'Unable to submit your review.');
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleNewsletterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNewsMsg('');
    setNewsErr('');
    setNewsBusy(true);
    try {
      if (mode === 'subscribe') {
        const res = await subscribeNewsletter(email.trim(), consent);
        setNewsMsg(res.message);
        setEmail('');
        setConsent(false);
      } else {
        const res = await unsubscribeNewsletter(email.trim());
        setNewsMsg(res.message);
        setEmail('');
      }
    } catch (err) {
      setNewsErr(err instanceof Error ? err.message : 'Unable to complete your request.');
    } finally {
      setNewsBusy(false);
    }
  }

  return (
    <>
      {/* 1. Customer Reviews & Experiences */}
      <section className="max-w-7xl mx-auto px-6 py-20 space-y-12" id="customer-reviews">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#380808]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#650F12]">
              <MessageSquareQuote size={13} /> Verified Customer Feedback
            </span>
            <h2 className="font-brand text-3xl md:text-4xl font-bold text-[#140C0C] tracking-[0.04em]">
              Customer Reviews &amp; Experiences
            </h2>
            <p className="text-sm text-[#5A5048] leading-relaxed">
              Genuine feedback submitted by shippers, traders, and corporate partners moving freight across East &amp; Central Africa. All reviews are moderated before publication.
            </p>
          </div>
          {averageRating && (
            <div className="rounded-[22px] border border-[#D4AF37]/40 bg-[#120D0D] px-6 py-4 text-[#F5F2EC] flex items-center gap-4 shrink-0 shadow-lg">
              <div className="text-3xl font-mono font-bold text-[#F4D58A] tabular-nums">
                {averageRating}
              </div>
              <div className="space-y-1">
                <StarRow value={Math.round(Number(averageRating))} size={14} />
                <div className="text-[11px] text-[#B9B0A4]">
                  {reviews.length} approved {reviews.length === 1 ? 'review' : 'reviews'}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Approved Reviews Feed */}
          <div className="lg:col-span-7">
            {loadingReviews ? (
              <div className="rounded-[24px] border border-[#380808]/10 bg-white p-10 flex items-center justify-center gap-3 text-sm text-[#6B6158]">
                <Loader2 size={18} className="animate-spin text-[#D4AF37]" />
                <span>Loading approved customer reviews…</span>
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-[24px] border border-[#380808]/10 bg-white p-10 text-center space-y-2 shadow-sm">
                <div className="mx-auto w-12 h-12 rounded-[16px] bg-[#D4AF37]/15 text-[#9B781E] flex items-center justify-center">
                  <Star size={22} />
                </div>
                <h3 className="font-brand text-lg font-semibold text-[#140C0C]">
                  Be the first to share your experience
                </h3>
                <p className="text-xs text-[#6B6158] max-w-md mx-auto leading-relaxed">
                  No approved customer reviews have been published yet. Share your experience with Kirenga Cargo Carriers using the form alongside — once reviewed by our team, it will appear here live.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-[24px] border border-[#380808]/10 bg-white p-6 shadow-sm hover:shadow-md hover:border-[#D4AF37]/45 transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <StarRow value={rev.rating} />
                      <p className="text-sm text-[#2A231E] leading-relaxed">
                        “{rev.reviewText}”
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#380808]/10 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#140C0C] truncate">
                        {rev.reviewerName}
                      </span>
                      <span className="text-[10px] font-mono text-[#7C7167] shrink-0">
                        {formatTimestamp(rev.createdAt)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Submit a Review Form */}
          <form
            onSubmit={handleReviewSubmit}
            className="lg:col-span-5 rounded-[26px] border border-[#D4AF37]/30 bg-[#120D0D] p-7 text-[#F5F2EC] shadow-xl space-y-5"
          >
            <div className="space-y-1">
              <h3 className="font-brand text-xl font-bold text-[#F4D58A]">
                Share Your Experience
              </h3>
              <p className="text-xs text-[#B9B0A4] leading-relaxed">
                Reviews are moderated before publication to keep feedback authentic and free from spam.
              </p>
            </div>

            {reviewMsg && (
              <div className="flex items-start gap-2 rounded-[16px] border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                <span>{reviewMsg}</span>
              </div>
            )}
            {reviewErr && (
              <div className="flex items-start gap-2 rounded-[16px] border border-red-400/40 bg-red-950/40 px-4 py-3 text-xs text-red-200">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{reviewErr}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B9B0A4]">
                Your name *
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-[16px] border border-[#D4AF37]/25 bg-[#080808]/80 px-4 py-2.5 text-sm text-[#F5F2EC] placeholder:text-[#6E655D] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B9B0A4]">
                Star rating *
              </label>
              <div className="flex items-center gap-2 rounded-[16px] border border-[#D4AF37]/20 bg-[#080808]/60 px-4 py-2.5">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = (hoverRating || rating) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-0.5 transition-transform hover:scale-110"
                    >
                      <Star
                        size={22}
                        className={active ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-white/25'}
                      />
                    </button>
                  );
                })}
                <span className="ml-auto text-xs font-mono text-[#F4D58A]">
                  {rating} / 5
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B9B0A4]">
                Your review *
              </label>
              <textarea
                required
                minLength={10}
                maxLength={800}
                rows={4}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Tell us about your cargo booking, transit speed, handling, or delivery experience…"
                className="w-full rounded-[16px] border border-[#D4AF37]/25 bg-[#080808]/80 px-4 py-3 text-sm text-[#F5F2EC] placeholder:text-[#6E655D] focus:outline-none focus:border-[#D4AF37] resize-none"
              />
              <div className="text-right text-[10px] font-mono text-[#7F766D]">
                {reviewText.length} / 800
              </div>
            </div>

            <button
              type="submit"
              disabled={reviewBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] px-5 py-3 text-sm font-bold text-[#080808] shadow-md hover:brightness-105 disabled:opacity-60 transition"
            >
              {reviewBusy ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
              {reviewBusy ? 'Submitting…' : 'Submit Review'}
            </button>
          </form>
        </div>
      </section>

      {/* 2. Email Newsletter Subscription */}
      <section className="max-w-7xl mx-auto px-6 pb-20" id="newsletter">
        <div className="rounded-[28px] border border-[#D4AF37]/35 bg-gradient-to-br from-[#080808] via-[#260708] to-[#0B1424] p-8 md:p-12 text-[#F5F2EC] shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F4D58A]">
                <Mail size={13} /> Company Updates
              </span>
              <h2 className="font-brand text-2xl md:text-3xl font-bold text-white tracking-[0.04em]">
                Stay Connected with Kirenga Cargo Carriers
              </h2>
              <p className="text-sm text-[#D6CFC5] leading-relaxed max-w-xl">
                Subscribe to receive company updates, cargo service announcements, destination updates and important logistics information.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('subscribe');
                    setNewsMsg('');
                    setNewsErr('');
                  }}
                  className={`rounded-full px-4 py-1.5 font-semibold transition ${
                    mode === 'subscribe'
                      ? 'bg-[#D4AF37] text-[#080808]'
                      : 'bg-white/10 text-[#D6CFC5] hover:bg-white/20'
                  }`}
                >
                  Subscribe
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('unsubscribe');
                    setNewsMsg('');
                    setNewsErr('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-semibold transition ${
                    mode === 'unsubscribe'
                      ? 'bg-[#D4AF37] text-[#080808]'
                      : 'bg-white/10 text-[#D6CFC5] hover:bg-white/20'
                  }`}
                >
                  <UserMinus size={13} /> Unsubscribe
                </button>
              </div>
            </div>

            <form onSubmit={handleNewsletterSubmit} className="lg:col-span-6 space-y-4">
              {newsMsg && (
                <div className="flex items-start gap-2 rounded-[16px] border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-xs text-emerald-200">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                  <span>{newsMsg}</span>
                </div>
              )}
              {newsErr && (
                <div className="flex items-start gap-2 rounded-[16px] border border-amber-400/40 bg-amber-950/45 px-4 py-3 text-xs text-amber-100">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{newsErr}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="flex-1 rounded-[16px] border border-[#D4AF37]/30 bg-black/55 px-4 py-3.5 text-sm text-white placeholder:text-[#8E8479] focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="submit"
                  disabled={newsBusy}
                  className="rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] px-6 py-3.5 text-sm font-bold text-[#080808] shadow-md hover:brightness-105 disabled:opacity-60 transition whitespace-nowrap inline-flex items-center justify-center gap-2"
                >
                  {newsBusy && <Loader2 size={15} className="animate-spin" />}
                  {mode === 'subscribe' ? 'Subscribe Now' : 'Confirm Unsubscribe'}
                </button>
              </div>

              {mode === 'subscribe' ? (
                <label className="flex items-start gap-2.5 text-[11px] text-[#B9B0A4] cursor-pointer leading-relaxed">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 rounded accent-[#D4AF37]"
                  />
                  <span>
                    I explicitly consent to receive email updates, route announcements, and logistics notices from Kirenga Cargo Carriers. I understand I can unsubscribe at any time using the option above.
                  </span>
                </label>
              ) : (
                <p className="text-[11px] text-[#B9B0A4]">
                  Enter the email address you subscribed with to immediately stop receiving marketing or announcement emails.
                </p>
              )}
            </form>
          </div>
        </div>
      </section>
    </>
  );
};
