import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import './FaqPage.css';

// Every answer below is taken from the policies already published on this site
// (Shipping & Delivery, Return & Refund Policy, Contact, Privacy Policy, About Us).
// If a policy changes, update the matching answer here too.
const FAQS = [
    {
        q: {
            en: 'Are your products 100% authentic?',
            bn: 'আপনাদের পণ্য কি ১০০% আসল?',
        },
        a: {
            en: 'Yes. BeautyHaat sells 100% genuine beauty, skincare, hair care and personal care products from local and international brands.',
            bn: 'হ্যাঁ। বিউটিহাট বাংলাদেশে দেশি ও আন্তর্জাতিক ব্র্যান্ডের ১০০% আসল বিউটি, স্কিনকেয়ার, হেয়ার কেয়ার ও পার্সোনাল কেয়ার পণ্য বিক্রি করে।',
        },
    },
    {
        q: {
            en: 'How do I place an order?',
            bn: 'কীভাবে অর্ডার করব?',
        },
        a: {
            en: 'Add the products you like to your cart, go to checkout, enter your delivery address, choose a payment method and confirm your order. If you have a coupon code, you can apply it at checkout.',
            bn: 'পছন্দের পণ্য কার্টে যোগ করুন, চেকআউটে গিয়ে ডেলিভারি ঠিকানা দিন, পেমেন্ট পদ্ধতি বেছে নিয়ে অর্ডার নিশ্চিত করুন। কুপন কোড থাকলে চেকআউটে ব্যবহার করতে পারবেন।',
        },
    },
    {
        q: {
            en: 'Which payment methods do you accept?',
            bn: 'কোন কোন পদ্ধতিতে পেমেন্ট করা যায়?',
        },
        a: {
            en: 'You can pay with Cash on Delivery or bKash.',
            bn: 'ক্যাশ অন ডেলিভারি অথবা বিকাশের মাধ্যমে পেমেন্ট করা যায়।',
        },
    },
    {
        q: {
            en: 'What is the delivery charge?',
            bn: 'ডেলিভারি চার্জ কত?',
        },
        a: {
            en: 'The delivery charge is 79 BDT inside Dhaka and 119 BDT outside Dhaka.',
            bn: 'ঢাকার ভেতরে ডেলিভারি চার্জ ৭৯ টাকা এবং ঢাকার বাইরে ১১৯ টাকা।',
        },
    },
    {
        q: {
            en: 'How long does delivery take?',
            bn: 'কত দিনের মধ্যে ডেলিভারি পাব?',
        },
        a: {
            en: 'Delivery takes 1 to 2 days inside Dhaka and 3 to 5 days outside Dhaka. Delivery may be delayed because of political, environmental or transportation issues or other unavoidable reasons. If that happens, our customer relationship team will let you know.',
            bn: 'ঢাকার ভেতরে ১–২ দিন এবং ঢাকার বাইরে ৩–৫ দিনের মধ্যে ডেলিভারি দেওয়া হয়। রাজনৈতিক পরিস্থিতি, প্রাকৃতিক দুর্যোগ, যানবাহন সংক্রান্ত বা অনিবার্য কোনো কারণে দেরি হলে আমাদের কাস্টমার রিলেশন টিম আপনাকে জানাবে।',
        },
    },
    {
        q: {
            en: 'What is closed box delivery?',
            bn: 'ক্লোজড বক্স ডেলিভারি কী?',
        },
        a: {
            en: 'We follow a closed box delivery policy to protect the authenticity of the products and the privacy of our customers, and to prevent product adulteration or modification.',
            bn: 'পণ্যের অথেন্টিসিটি ও কাস্টমারের গোপনীয়তা বজায় রাখতে এবং পণ্যে ভেজাল বা কোনো ধরনের পরিবর্তন রোধ করতে আমরা ‘ক্লোজড বক্স ডেলিভারি’ পলিসি অনুসরণ করি।',
        },
    },
    {
        q: {
            en: 'How are the products packaged?',
            bn: 'পণ্য কীভাবে প্যাকেজিং করা হয়?',
        },
        a: {
            en: 'Products are packed in cardboard boxes together with your invoice. Each product is packaged individually, and fragile items such as bottles are secured with bubble wrap.',
            bn: 'ইনভয়েস সহ পণ্য কার্ডবোর্ডের বক্সে প্যাক করা হয়। প্রতিটি পণ্য আলাদাভাবে সাবধানে প্যাক করা হয় এবং বোতলের মতো ভঙ্গুর পণ্য বাবল র‍্যাপ দিয়ে সুরক্ষিত থাকে।',
        },
    },
    {
        q: {
            en: 'What should I do if I receive a damaged, defective or wrong product?',
            bn: 'ক্ষতিগ্রস্ত, ত্রুটিপূর্ণ বা ভুল পণ্য পেলে কী করব?',
        },
        a: {
            en: 'Contact our Customer Relationship Management department as soon as possible through our inbox or the hotline +8801805744174, with a picture or video as proof. A complaint is valid for 3 days from the day you receive the product. We will replace the product or issue a full refund after the damaged or defective product has been returned, and you will not be charged additional shipping fees for the replacement.',
            bn: 'যত দ্রুত সম্ভব ছবি বা ভিডিও প্রমাণসহ আমাদের কাস্টমার রিলেশনশিপ ম্যানেজমেন্ট বিভাগে ইনবক্স অথবা হটলাইন +৮৮০১৮০৫৭৪৪১৭৪ নম্বরে জানান। পণ্য হাতে পাওয়ার ৩ দিনের মধ্যে অভিযোগ করতে হবে। ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ পণ্য ফেরত পাওয়ার পর আমরা পণ্যটি প্রতিস্থাপন করব অথবা পূর্ণ রিফান্ড দেব; প্রতিস্থাপনের জন্য অতিরিক্ত শিপিং চার্জ নেওয়া হবে না।',
        },
    },
    {
        q: {
            en: 'Can I return a product if I changed my mind or do not like it?',
            bn: 'মন বদলালে বা পণ্য পছন্দ না হলে কি ফেরত দেওয়া যায়?',
        },
        a: {
            en: 'No. Products are not exchanged or returned if you change your mind, or if you do not like the smell, texture, colour or design. Used or swatched products, liquid or semi-liquid products and Clearance Sale products are not eligible for exchange or refund, and the return policy is not valid once the seal is broken.',
            bn: 'না। পণ্য কেনার পর মত বদলালে, কিংবা গন্ধ, টেক্সচার, রং বা ডিজাইন পছন্দ না হলে এক্সচেঞ্জ বা ফেরত দেওয়া হয় না। ব্যবহৃত বা সোয়াচ করা পণ্য, তরল বা অর্ধতরল পণ্য এবং ক্লিয়ারেন্স সেলের পণ্যও এক্সচেঞ্জ বা রিফান্ডের আওতায় পড়ে না। সিল ভাঙার পর রিটার্ন পলিসি প্রযোজ্য নয়।',
        },
    },
    {
        q: {
            en: 'How do I send a product back, and what does it cost?',
            bn: 'পণ্য কীভাবে ফেরত পাঠাব এবং খরচ কত?',
        },
        a: {
            en: 'Inside and outside Dhaka, our Customer Relationship Management department arranges pickup through a third-party courier at no cost to you (conditions apply). Pickup can take up to 7 working days, and after the product reaches us, the exchange delivery can take up to 7 more working days. Please return the original invoice, the BeautyHaat box and the undamaged product packaging (where applicable) with the product.',
            bn: 'ঢাকার ভেতরে ও বাইরে উভয় ক্ষেত্রেই আমাদের কাস্টমার রিলেশনশিপ ম্যানেজমেন্ট বিভাগ থার্ড-পার্টি কুরিয়ারের মাধ্যমে পিকআপের ব্যবস্থা করে এবং এতে আপনার কোনো খরচ হয় না (শর্ত প্রযোজ্য)। পিকআপে সর্বোচ্চ ৭ কর্মদিবস লাগতে পারে এবং পণ্য আমাদের কাছে পৌঁছানোর পর এক্সচেঞ্জ ডেলিভারিতে আরও সর্বোচ্চ ৭ কর্মদিবস লাগতে পারে। মূল ইনভয়েস, বিউটিহাট বক্স এবং অক্ষত প্যাকেজিং বক্স (প্রযোজ্য ক্ষেত্রে) পণ্যের সাথে ফেরত দিতে হবে।',
        },
    },
    {
        q: {
            en: 'How can I contact BeautyHaat?',
            bn: 'কীভাবে বিউটিহাটের সাথে যোগাযোগ করব?',
        },
        a: {
            en: 'Call our hotline on 01805744174 or email beautyhaat52@gmail.com. Business hours are Monday to Friday, 9:00 AM to 6:00 PM.',
            bn: 'আমাদের হটলাইন ০১৮০৫৭৪৪১৭৪ নম্বরে কল করুন অথবা beautyhaat52@gmail.com ঠিকানায় ইমেইল করুন। অফিস সময়: সোমবার থেকে শুক্রবার, সকাল ৯টা থেকে সন্ধ্যা ৬টা।',
        },
    },
    {
        q: {
            en: 'How is my personal information used?',
            bn: 'আমার ব্যক্তিগত তথ্য কীভাবে ব্যবহার করা হয়?',
        },
        a: {
            en: 'We use your information to process your orders, manage your account and improve our website. Your name and address may be shared with our courier or supplier so that your order can be delivered. Please read our Privacy Policy for the full details.',
            bn: 'আপনার অর্ডার প্রসেস করা, অ্যাকাউন্ট পরিচালনা এবং আমাদের ওয়েবসাইটের মান উন্নত করতে আপনার তথ্য ব্যবহার করা হয়। ডেলিভারির জন্য আপনার নাম ও ঠিকানা কুরিয়ার বা সরবরাহকারীর সাথে শেয়ার করা হতে পারে। বিস্তারিত জানতে আমাদের প্রাইভেসি পলিসি পড়ুন।',
        },
    },
];

const FaqPage = () => {
    const [language, setLanguage] = useState('en');
    const t = (obj) => obj[language];

    const faqSchema = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQS.map((item) => ({
            '@type': 'Question',
            name: item.q.en,
            acceptedAnswer: { '@type': 'Answer', text: item.a.en },
        })),
    };

    return (
        <div className="faq-page">
            <Helmet>
                <title>FAQ - Delivery, Payment & Returns | BeautyHaat</title>
                <meta
                    name="description"
                    content="Answers to common questions about ordering, payment, delivery charges and times, returns and refunds at BeautyHaat, Bangladesh."
                />
                <link rel="canonical" href="https://beautyhaat.com/faq" />
                <meta property="og:type" content="website" />
                <meta property="og:title" content="FAQ - Delivery, Payment & Returns | BeautyHaat" />
                <meta
                    property="og:description"
                    content="Answers to common questions about ordering, payment, delivery charges and times, returns and refunds at BeautyHaat, Bangladesh."
                />
                <meta property="og:url" content="https://beautyhaat.com/faq" />
                <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>
            </Helmet>

            <div className="faq-header">
                <h1>{language === 'en' ? 'Frequently Asked Questions' : 'সচরাচর জিজ্ঞাসা'}</h1>
                <div className="faq-lang-toggle">
                    <button
                        type="button"
                        className={language === 'en' ? 'active' : ''}
                        onClick={() => setLanguage('en')}
                    >
                        English
                    </button>
                    <button
                        type="button"
                        className={language === 'bn' ? 'active' : ''}
                        onClick={() => setLanguage('bn')}
                    >
                        বাংলা
                    </button>
                </div>
            </div>

            <div className="faq-list">
                {FAQS.map((item) => (
                    <details className="faq-item" key={item.q.en}>
                        <summary>{t(item.q)}</summary>
                        <p>{t(item.a)}</p>
                    </details>
                ))}
            </div>

            <p className="faq-more">
                {language === 'en' ? 'More details: ' : 'বিস্তারিত: '}
                <Link to="/shipping-delivery">{language === 'en' ? 'Shipping & Delivery' : 'শিপিং ও ডেলিভারি'}</Link>
                {' | '}
                <Link to="/refund-policy">{language === 'en' ? 'Refund Policy' : 'রিফান্ড পলিসি'}</Link>
                {' | '}
                <Link to="/privacy-policy">{language === 'en' ? 'Privacy Policy' : 'প্রাইভেসি পলিসি'}</Link>
                {' | '}
                <Link to="/contact">{language === 'en' ? 'Contact us' : 'যোগাযোগ'}</Link>
            </p>
        </div>
    );
};

export default FaqPage;
