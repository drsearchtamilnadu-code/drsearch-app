# Review writing rules

"Get reviews" follows the writing rules of review.beingbrief.in (`lib/ai.ts`, `lib/dedup.ts` and `app/api/review/generate/route.ts` there, commit 247eb78), except where a rule would put something untrue into a customer's review. Google removes fake reviews and can restrict the business profile.

## Same as review.beingbrief.in
| Rule | Here |
|---|---|
| The customer confirms it is their real experience | Tick box, also checked by the server |
| Casual, local way of writing | Yes |
| English, Tamil, Tanglish, Hindi, with a language per business | Yes; the customer can change it |
| Short, medium or long | The customer chooses (the website picks at random) |
| Different openings | Chosen from what the customer gave |
| Service and area used naturally | Yes, when the customer picked them |
| Banned stock phrases, no "yaar" or "bhai" | Yes, unless the customer typed them |
| No made-up people, names or referrals | Yes |
| No near-identical reviews for one business | Same limits. Only scrambled codes are stored, not the text |
| Copy the review, then Google opens after 2 seconds | Yes |

## Left out
| Rule on review.beingbrief.in | Why |
|---|---|
| Always send 5 stars | The customer chooses the stars |
| Add a visit time ("last Tuesday") | The customer did not say it |
| Made-up opening stories (power cuts, a past bad installer, long hesitation) | They did not happen to this customer |
| A feeling picked at random (relief, surprise) | The customer did not say it |
| Insert a business keyword, or the business's city | The business would be writing part of the review. The service the customer picked is named instead |
| Free-text instructions per business, such as brands to mention | Same reason |
| Only positive choices ("Team came on time") | Customers mark each neutral point "Good" or "Could be better" |
| A random slang word ("da", "itself") in every review | It imitates a person instead of using the customer's words |
| Ready-made fallback reviews ("it's holding up well") | They invent results. The fallback lists the customer's own answers |
