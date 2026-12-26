"""Expense Filer src/categories.js at a4b446c. First matching rule wins."""

import re

RULES = (
    (
        "Card bill payment",
        re.compile(
            r"cred\.?club|cred club|credit card (bill|payment)|cc payment|billdesk.*card|autopay.*card",
            re.ASCII,
        ),
    ),
    (
        "Investments",
        re.compile(
            r"paytm ?money|groww|zerodha|upstox|kuvera|mutual fund|indian clearing|\bnach(?![a-z])|\bsip(?![a-z])|camsonline|kfintech|coin by",
            re.ASCII,
        ),
    ),
    (
        "Travel",
        re.compile(r"justwravel|make ?my ?trip|wanderers|hostel|zostel", re.ASCII),
    ),
    (
        "Shopping",
        re.compile(r"hennes|\bh ?(and|&) ?m\b|aditya birla|souvenir", re.ASCII),
    ),
    ("Subscriptions", re.compile(r"leetcode", re.ASCII)),
    ("Health & fitness", re.compile(r"\bdsi\b", re.ASCII)),
    ("Groceries", re.compile(r"dragon supe|7 ?eleven|supermarket", re.ASCII)),
    ("Eating out", re.compile(r"\bpvr\b|devyani|cucin|lehvenda", re.ASCII)),
    ("Bills & utilities", re.compile(r"challan|traffic police", re.ASCII)),
    ("Cash withdrawal", re.compile(r"\batm(?![a-z])|wdl", re.ASCII)),
    (
        "Food delivery",
        re.compile(
            r"swiggy(?! ?instamart)|zomato|eternal|eatsure|dominos|domino|pizza hut|kfc|mcdonald|burger king|subway|faasos|box8|behrouz|tenten|protein chef",
            re.ASCII,
        ),
    ),
    (
        "Groceries",
        re.compile(
            r"blinkit|instamart|zepto|bigbasket|bb ?now|dmart|amazon ?pay in grocery|grocery|jiomart|reliance fresh|more retail|nature.?s basket|milk|dairy|fresh",
            re.ASCII,
        ),
    ),
    (
        "Eating out",
        re.compile(
            r"restaurant|cafe|café|coffee|starbucks|\bchai(?!t)|\bbar |brew|kitchen|dhaba|bakery|sweets|hotel",
            re.ASCII,
        ),
    ),
    (
        "Travel",
        re.compile(
            r"uber|\bola(?![a-z])|olacabs|olamoney|rapido|indigo|air ?india|vistara|akasa|irctc|makemytrip|goibibo|cleartrip|ixigo|redbus|metro|fastag|parking|airport|railway",
            re.ASCII,
        ),
    ),
    (
        "Fuel",
        re.compile(r"petrol|fuel|hpcl|bpcl|indian oil|iocl|shell|nayara", re.ASCII),
    ),
    (
        "Subscriptions",
        re.compile(
            r"netflix|\bapple|spotify|youtube|google|prime video|hotstar|jiocinema|sony ?liv|zee5|icloud|microsoft|openai|anthropic|claude|linkedin|naukri|notion|github",
            re.ASCII,
        ),
    ),
    (
        "Bills & utilities",
        re.compile(
            r"airtel|jio|vodafone|\bvi\b|bsnl|electric|msedcl|bescom|tata power|adani|broadband|act fibernet|recharge|gas(?![a-z])|water bill|insurance|\blic(?![a-z])|licindia|policy",
            re.ASCII,
        ),
    ),
    (
        "Health & fitness",
        re.compile(
            r"chemist|pharma|medical|apollo|medplus|netmeds|1mg|hospital|clinic|diagnostic|\blabs?(?![a-z])|pathlab|labs(?![a-z])|\bcult(?![a-z])|cultfit|gym|fitness|decathlon|marathon|running|health",
            re.ASCII,
        ),
    ),
    (
        "Rent & home",
        re.compile(
            r"\brent|nobroker|housing|maintenance|society|urban ?company|furniture|ikea|pepperfry",
            re.ASCII,
        ),
    ),
    (
        "Shopping",
        re.compile(
            r"amazon|flipkart|myntra|ajio|nykaa|tata ?cliq|meesho|croma|reliance digital|whole truth|shop|store|mart|retail|lifestyle|zara|h&m|uniqlo|westside|pantaloons|decathlon",
            re.ASCII,
        ),
    ),
)
