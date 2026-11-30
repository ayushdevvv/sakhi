# Data Provenance and Responsible Use

SakhiSarthi keeps national public statistics separate from the private operating data of a participating SHG.

## Official public context bundled with the app

| Indicator | Value | Reference date / scope | Source |
|---|---:|---|---|
| SHG members mobilised under DAY-NRLM | Approximately 10.13 crore | 12 Nov 2026 | MoRD / PIB backgrounder, 15 Nov 2026 |
| SHGs under DAY-NRLM | 94.40 lakh | 12 Nov 2026 | MoRD / PIB backgrounder, 15 Nov 2026 |
| Enterprises supported under DAY-NRLM | 53,80,137 | Progress during FY 2023–24 to FY 2025–26; reported 7 Aug 2026 | MoRD / PIB |
| Bank credit disbursed | ₹6,38,339.43 crore | Progress during FY 2023–24 to FY 2025–26; reported 7 Aug 2026 | MoRD / PIB |
| Capitalisation support | ₹33,335.92 crore | Progress during FY 2023–24 to FY 2025–26; reported 7 Aug 2026 | MoRD / PIB |
| Women SHGs credit-linked | 57.60 lakh | FY 2025–26 | MoRD / PIB, 7 Aug 2026 |
| States with state-level SHG product brands | 25 | Reported 7 Aug 2026 | MoRD / PIB |
| Sales at four national Saras Melas | ₹35.73 crore | FY 2025–26 | MoRD / PIB, 4 Aug 2026 |
| eSaras named commerce partners | GeM, ONDC, Amazon, Flipkart, Meesho, JioMart | Reported 7 Aug 2026 | MoRD / PIB |
| Lakhpati Didis enabled | 3.76 crore | As of June 2026; household-income definition applies | MoRD / PIB backgrounder, 15 Nov 2026 |
| Change in average monthly household income | +61% | IIM Ahmedabad evaluation, 6,531 respondents across 17 States/UTs | IIM Ahmedabad study as reported by PIB, 15 Nov 2026 |
| Change in average monthly savings | +61.7% | Same evaluation scope | IIM Ahmedabad study as reported by PIB, 15 Nov 2026 |

These are programme-level or study-level figures, not SakhiSarthi user counts, SHG operating records or impact produced by SakhiSarthi. The enterprise, credit and capitalisation figures are cumulative progress across FY 2023–24 to FY 2025–26, not current balances. Credit linkage does not imply a group has a particular approved loan amount. The Lakhpati Didi benchmark is based on **household income** of at least ₹1 lakh per year, not the individual member earnings recorded by SakhiSarthi. The IIM Ahmedabad changes are findings for the surveyed households, not a national causal estimate.

Primary source links:

- PIB DAY-NRLM progress, enterprise support, credit, capitalisation and market access, 7 Aug 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2296024&lang=1&reg=3
- PIB Saras Melas and eSaras overview, 4 Aug 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294312&lang=1&reg=6
- PIB Lakhpati Didi backgrounder, 15 Nov 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336452&lang=1&reg=3
- OGD DAY-NRLM catalogue: https://data.gov.in/catalog/national-rural-livelihoods-mission

## State-wise SHG enterprise counts registered on SHE-LEAPS

The repository includes a public aggregate table in `data/public_she_leaps_state_enterprises.csv` and `.json`. It reproduces the 34 State/UT counts in the Ministry of Rural Development's SHE-LEAPS annexure (Release ID 2294306, 4 Aug 2026), total 11,22,871. The same aggregate is exposed read-only at `/api/v1/public-data/state-enterprises`.

These are **enterprises registered on SHE-LEAPS** as presented in the annexure. They are not SHG member counts, are not necessarily currently active enterprises, do not indicate production capacity or order readiness, and are not SakhiSarthi customers. Do not use them to seed local member or order records.

Source: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294306&lang=2&reg=48

## Public catalogue reference (not a runtime integration)

The OGD catalogue listing for **Village-wise Self Help Group (SHG) and Members Count** is retained as a source-research note only. Its resource identifier was not verified from the reviewed catalogue page. The SakhiSarthi AWS application does not call this catalogue, does not require an OGD API key and does not import public aggregates into SHG operational records.

## Local automated test fixtures

The automated test suite may create a synthetic organisation, SHG, members, buyer records, orders, member capacities, skills, inventory, task history and earnings in an isolated temporary SQLite database. Names such as Udaan Mahila Self Help Group, Sunita Devi and Aarohan Retail are test placeholders. These fixtures are not real customer records, government records or evidence of deployed operations. They are not available as user-facing accounts or public workspaces.

## Participating SHG data

Real member and group information must be collected directly from participating groups with informed consent, accessible notice, a clear lawful purpose and a documented retention policy. Collect only what is required for work planning and financial transparency. Provide a non-smartphone assisted access route. Do not infer literacy, income, health, caste, religion, financial status or household circumstances from unrelated data.

Recommended onboarding fields:

- Group-approved member code and preferred display name.
- Contact details only when necessary for login and communication.
- Preferred language.
- Skills and the method/date by which they were verified.
- Member-declared availability and capacity.
- Work preferences.
- Tasks, quantities, agreed rates, QC and earnings generated during the pilot.

No member should be enrolled in a production task or financial ledger using national aggregate data.
