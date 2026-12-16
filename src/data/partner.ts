export const PARTNER_CONTACT_EMAIL = 'dennis@amie.so'

/** Link to the /partner contact form with this option preselected (grid lightbox). */
export function partnerContactHref(option: PartnerOption): string {
  return `/partner?type=${option.id}#contact`
}

export interface PartnerOption {
  id: string
  name: string
  /** Short supporting line shown on the grid card */
  tagline: string
  /** Fuller pitch shown on the /partner page */
  description: string
  /** Subject line of the contact-form email, before " — {sender}" */
  subject: string
  /** Label of the optional link field in the contact form */
  linkLabel: string
  /** Placeholder of the message field in the contact form */
  messagePlaceholder: string
}

export const PARTNER_SELECT_EVENT = 'partner:select'

export const PARTNER_OPTIONS: PartnerOption[] = [
  {
    id: 'reach',
    name: 'Advertise',
    tagline: 'Reach founders & product teams',
    description:
      'Put your product in front of a focused audience of founders, designers, and product builders. Sponsor the grid, the newsletter, or a featured slot.',
    subject: 'Advertising inquiry',
    linkLabel: 'Website',
    messagePlaceholder: 'What are you promoting, and what kind of placement are you after?',
  },
  {
    id: 'launch-support',
    name: 'Launch support',
    tagline: 'Get help shipping your launch video',
    description:
      'From script to final cut, we help you plan, produce, and launch a video that lands. Hands-on support for your next big moment.',
    subject: 'Launch support request',
    linkLabel: 'Website',
    messagePlaceholder: 'What are you launching, and when?',
  },
  {
    id: 'find-editor',
    name: 'Hire an editor',
    tagline: 'Get matched with the right video editor',
    description:
      'Know what you want but not who can make it? We connect you with vetted editors from our network — matched to your style, budget, and timeline.',
    subject: 'Editor match request',
    linkLabel: 'Website',
    messagePlaceholder: 'What kind of video, rough budget, and timeline?',
  },
  {
    id: 'submit',
    name: 'Submit',
    tagline: 'Add your launch video to Lowkey',
    description:
      'Made something great? Submit your launch video to be featured in the curated collection seen by thousands of builders.',
    subject: 'Video submission',
    linkLabel: 'Video link',
    messagePlaceholder: 'Anything we should know about the video or who made it?',
  },
]
