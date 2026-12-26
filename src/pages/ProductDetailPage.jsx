import React, { useState, useEffect, useContext } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import axiosInstance from '../api/AxiosInstance';
import { Helmet } from 'react-helmet-async';
import './ProductDetailPage.css';
import ProductGallery from '../components/productDetails/ProductGallery';
import ProductInfo from '../components/productDetails/ProductInfo';
import { Tabs, Tab } from '../components/productDetails/Tabs';
import ProductReviews from '../components/review/ProductReviews';
import FrequentlyBoughtTogether from '../components/productDetails/FrequentlyBoughtTogether';
import SimilarProducts from '../components/productDetails/SimilarProducts';
import ProductCarouselSection from '../components/productDetails/ProductCarouselSection';
import { WishlistContext } from '../context/WishlistContext';
import { slugify } from '../utils/slugify';
import { readPreloadedProduct } from '../utils/preloadedProduct';

// Structured data for Google Merchant listings. These values MUST match what the site tells customers:
//   - Shipping & Delivery page: 79 BDT inside Dhaka (1-2 days), 119 BDT outside Dhaka (3-5 days)
//   - Return & Refund Policy page: complaints for damaged/defective/wrong items within 3 days of receipt,
//     courier pickup arranged by BeautyHaat, no change-of-mind returns.
// If a policy changes, update it here AND in deploy/cloudflare-seo-worker.js (which has a copy).
const MERCHANT_RETURN_POLICY = {
    "@type": "MerchantReturnPolicy",
    "applicableCountry": "BD",
    "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
    "merchantReturnDays": 3,
    "returnMethod": "https://schema.org/ReturnByMail",
    "returnFees": "https://schema.org/FreeReturn",
    "merchantReturnLink": "https://beautyhaat.com/refund-policy"
};

// Delivery times match the Shipping & Delivery page: Dhaka 1-2 days in total, outside Dhaka 3-5 days in total
// (handling 0-1 day + transit 1 day, or handling 0-1 day + transit 3-4 days). Keep the worker file in sync.
// If your real dispatch time is different, change HANDLING_TIME and keep the totals matching the policy page.
const HANDLING_TIME = { "@type": "QuantitativeValue", "minValue": 0, "maxValue": 1, "unitCode": "DAY" };

const SHIPPING_DETAILS = [
    {
        "@type": "OfferShippingDetails",
        "shippingRate": { "@type": "MonetaryAmount", "value": "79", "currency": "BDT" },
        "shippingDestination": { "@type": "DefinedRegion", "addressCountry": "BD", "addressRegion": "Dhaka" },
        "deliveryTime": {
            "@type": "ShippingDeliveryTime",
            "handlingTime": HANDLING_TIME,
            "transitTime": { "@type": "QuantitativeValue", "minValue": 1, "maxValue": 1, "unitCode": "DAY" }
        }
    },
    {
        "@type": "OfferShippingDetails",
        "shippingRate": { "@type": "MonetaryAmount", "value": "119", "currency": "BDT" },
        "shippingDestination": { "@type": "DefinedRegion", "addressCountry": "BD" },
        "deliveryTime": {
            "@type": "ShippingDeliveryTime",
            "handlingTime": HANDLING_TIME,
            "transitTime": { "@type": "QuantitativeValue", "minValue": 3, "maxValue": 4, "unitCode": "DAY" }
        }
    }
];

const ProductDetailPage = () => {
    const { slug } = useParams();
    // First render uses the product embedded by the Cloudflare worker (if any) so the page never
    // shows a skeleton/error that looks identical for every product.
    const [product, setProduct] = useState(() => readPreloadedProduct(slug));
    const [loading, setLoading] = useState(() => !readPreloadedProduct(slug));
    const [error, setError] = useState(null);
    const [notFound, setNotFound] = useState(false);
    const [redirectSlug, setRedirectSlug] = useState(null);
    const { addToWishlist, removeFromWishlist, isInWishlist } = useContext(WishlistContext);

    const isLegacyNumericId = /^\d+$/.test(slug);

    // 1. Fetch Product Details
    useEffect(() => {
        // true on the first load of a product the worker already embedded in the HTML
        const hasPreloaded = !!product && product.slug === slug;

        const fetchProductDetails = async () => {
            try {
                if (!hasPreloaded) setLoading(true);
                setError(null);
                setNotFound(false);
                setRedirectSlug(null);

                if (isLegacyNumericId) {
                    const response = await axiosInstance.get(`/api/v1/product/detail/${slug}`);
                    const data = response.data.data;
                    if (data?.slug) {
                        setRedirectSlug(data.slug);
                        setProduct(data);
                    } else {
                        setProduct(null);
                        setNotFound(true);          // really missing
                    }
                } else {
                    const response = await axiosInstance.get(`/api/v1/product/detail/slug/${slug}`);
                    if (response.data?.data) {
                        setProduct(response.data.data);
                    } else {
                        setProduct(null);
                        setNotFound(true);          // really missing
                    }
                }
            } catch (err) {
                console.error(err);
                if (err.response?.status === 404) {
                    setProduct(null);
                    setNotFound(true);              // confirmed 404 only
                } else if (!hasPreloaded) {
                    setProduct(null);
                    setError('Failed to load product details.');   // temporary failure
                }
                // else: temporary failure but we already show the embedded product: keep it.
            } finally {
                setLoading(false);
            }
        };

        fetchProductDetails();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug]);

    // 2. META PIXEL: VIEW CONTENT EVENT
    useEffect(() => {
        if (product && window.fbq) {
            window.fbq('track', 'ViewContent', {
                content_ids: [product.productId],
                content_name: product.name,
                content_type: 'product',
                value: product.discountedPrice || product.originalPrice || 0,
                currency: 'BDT'
            });
        }
    }, [product]);

    // The Cloudflare worker (deploy/cloudflare-seo-worker.js) puts the product's SEO tags into the
    // very first HTML Google receives, marked data-rh="true". On React 19, react-helmet-async v3
    // does not replace those, it only adds its own. Once this page has rendered its own identical
    // tags (the effect runs after React has put them in <head>), remove the worker's copies so
    // the page does not end up with two titles / descriptions / canonicals / Product JSON-LD.
    useEffect(() => {
        if (!product) return;
        document.querySelectorAll('[data-rh="true"]').forEach((el) => el.remove());
    }, [product]);

    /* ================= SKELETON LOADER STATE ================= */
    if (loading) {
        return (
            <div className="pdp-container container pdp-skeleton-container">
                <Helmet>
                    <meta name="robots" content="index, follow" />
                </Helmet>
                <div className="pdp-main-content">
                    <div className="pdp-skeleton-gallery">
                        <div className="pdp-skeleton-box pdp-skeleton-main-image"></div>
                        <div className="pdp-skeleton-thumbnails">
                            <div className="pdp-skeleton-box pdp-skeleton-thumb"></div>
                            <div className="pdp-skeleton-box pdp-skeleton-thumb"></div>
                            <div className="pdp-skeleton-box pdp-skeleton-thumb"></div>
                            <div className="pdp-skeleton-box pdp-skeleton-thumb"></div>
                        </div>
                    </div>

                    <div className="pdp-skeleton-info">
                        <div className="pdp-skeleton-box pdp-skeleton-brand"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-title"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-title-short"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-rating"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-price"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-button-bar"></div>
                        <div className="pdp-skeleton-bullets">
                            <div className="pdp-skeleton-box pdp-skeleton-line"></div>
                            <div className="pdp-skeleton-box pdp-skeleton-line"></div>
                            <div className="pdp-skeleton-box pdp-skeleton-line short"></div>
                        </div>
                    </div>
                </div>

                <div className="pdp-skeleton-extra">
                    <div className="pdp-skeleton-tabs-header">
                        <div className="pdp-skeleton-box pdp-skeleton-tab-btn"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-tab-btn"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-tab-btn"></div>
                    </div>
                    <div className="pdp-skeleton-tab-body">
                        <div className="pdp-skeleton-box pdp-skeleton-line"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-line"></div>
                        <div className="pdp-skeleton-box pdp-skeleton-line short"></div>
                    </div>
                </div>
            </div>
        );
    }

    // Direct client redirect for legacy numeric URLs (with canonical hint for crawlers)
    if (redirectSlug) {
        return (
            <>
                <Helmet>
                    <link rel="canonical" href={`https://beautyhaat.com/product/${redirectSlug}`} />
                </Helmet>
                <Navigate to={`/product/${redirectSlug}`} replace />
            </>
        );
    }

    // ONLY output noindex when fetching is complete AND product is genuinely missing
// Confirmed missing → noindex
    if (!loading && notFound) {
        return (
            <div className="pdp-error container">
                <Helmet>
                    <title>Product Not Found | BeautyHaat</title>
                    <meta name="robots" content="noindex, follow" />
                </Helmet>
                <div style={{ padding: '50px 0', textAlign: 'center' }}>
                    <h2>Product Not Found</h2>
                    <p>The requested product could not be found or has been removed.</p>
                </div>
            </div>
        );
    }

// Temporary failure (network, 5xx, 401/403) → NO noindex
    if (!loading && (!product || error)) {
        return (
            <div className="pdp-error container">
                <Helmet><title>BeautyHaat</title></Helmet>
                <div style={{ padding: '50px 0', textAlign: 'center' }}>
                    <h2>Couldn't load this product</h2>
                    <button onClick={() => window.location.reload()}>Try again</button>
                </div>
            </div>
        );
    }

    const isWishlisted = product ? isInWishlist(product.productId) : false;

    const handleWishlistToggle = () => {
        if (!product) return;
        if (isWishlisted) {
            removeFromWishlist(product.productId);
        } else {
            addToWishlist(product);
        }
    };

    const productSlug = product.slug || slug;

    const schemaData = {
        "@context": "https://schema.org/",
        "@type": "Product",
        "name": product.name,
        "image": product.imageUrls && product.imageUrls.length > 0 ? product.imageUrls : undefined,
        "description": product.description,
        "sku": product.sku || String(product.productId),
        "brand": {
            "@type": "Brand",
            "name": product.brandName || "BeautyHaat"
        },
        "offers": {
            "@type": "Offer",
            "url": `https://beautyhaat.com/product/${productSlug}`,
            "priceCurrency": "BDT",
            "price": product.discountedPrice || product.originalPrice,
            "itemCondition": "https://schema.org/NewCondition",
            "availability": product.quantity > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            "hasMerchantReturnPolicy": MERCHANT_RETURN_POLICY,
            "shippingDetails": SHIPPING_DETAILS
        },
        ...(product.rating > 0 && product.numReviews > 0 && {
            "aggregateRating": {
                "@type": "AggregateRating",
                "ratingValue": product.rating,
                "reviewCount": product.numReviews
            }
        }),
        // Only real customer reviews. Google penalises invented ones.
        ...(product.reviews?.length > 0 && {
            "review": product.reviews.map((r) => ({
                "@type": "Review",
                "author": { "@type": "Person", "name": r.author },
                "datePublished": r.datePublished || undefined,
                "reviewBody": r.comment,
                "reviewRating": { "@type": "Rating", "ratingValue": r.rating, "bestRating": 5, "worstRating": 1 }
            }))
        })
    };

    // The product API returns the category as a plain string in `categoryNames`.
    // Reading product.category?.name always fell back to "Shop", so every breadcrumb in the
    // structured data pointed to /category/shop - a URL that does not exist.
    const categoryName = product.categoryNames || product.category?.name || "Shop";
    const categorySlug = product.category?.slug || slugify(categoryName);

    const breadcrumbSchema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": 1,
                "name": "Home",
                "item": "https://beautyhaat.com/"
            },
            {
                "@type": "ListItem",
                "position": 2,
                "name": categoryName,
                "item": categoryName === "Shop" ? "https://beautyhaat.com/shop" : `https://beautyhaat.com/category/${categorySlug}`
            },
            {
                "@type": "ListItem",
                "position": 3,
                "name": product.name,
                "item": `https://beautyhaat.com/product/${productSlug}`
            }
        ]
    };

    return (
        <div className="pdp-container container">

            <Helmet>
                <title>{`${product.name} | BeautyHaat`}</title>
                <meta name="description" content={product.description ? product.description.substring(0, 160) : 'Buy quality beauty products at BeautyHaat.'} />
                <meta name="robots" content="index, follow, max-image-preview:large" />
                <link rel="canonical" href={`https://beautyhaat.com/product/${productSlug}`} />

                {/* Open Graph / Facebook */}
                <meta property="og:type" content="product" />
                <meta property="og:title" content={`${product.name} | BeautyHaat`} />
                <meta property="og:description" content={product.description ? product.description.substring(0, 160) : 'Buy quality beauty products at BeautyHaat.'} />
                <meta property="og:url" content={`https://beautyhaat.com/product/${productSlug}`} />
                {product.imageUrls && product.imageUrls.length > 0 && (
                    <meta property="og:image" content={product.imageUrls[0]} />
                )}
                <meta property="product:price:amount" content={product.discountedPrice || product.originalPrice} />
                <meta property="product:price:currency" content="BDT" />

                {/* Twitter Card */}
                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:title" content={`${product.name} | BeautyHaat`} />
                <meta name="twitter:description" content={product.description ? product.description.substring(0, 160) : 'Buy quality beauty products at BeautyHaat.'} />
                {product.imageUrls && product.imageUrls.length > 0 && (
                    <meta name="twitter:image" content={product.imageUrls[0]} />
                )}

                <script type="application/ld+json">
                    {JSON.stringify(schemaData)}
                </script>

                <script type="application/ld+json">
                    {JSON.stringify(breadcrumbSchema)}
                </script>
            </Helmet>

            <div className="pdp-main-content">
                <ProductGallery imageUrls={product.imageUrls} />

                <ProductInfo
                    product={product}
                    isWishlisted={isWishlisted}
                    onWishlistToggle={handleWishlistToggle}
                />
            </div>

            <FrequentlyBoughtTogether mainProduct={product} />

            <div className="pdp-extra-info" id="full-description">
                <Tabs>
                    <Tab label="Description">
                        <div className="pdp-description">
                            <h4>Brief Description</h4>
                            <p>{product.description}</p>

                            <h4>Please Note</h4>
                            <p>For any variation of products, the packaging may differ from the image shown as brands frequently change their packaging and pictures.</p>
                        </div>
                    </Tab>
                    <Tab label="Available Offers">
                        <div>
                            <p>No offers are available at this time.</p>
                        </div>
                    </Tab>
                    <Tab label={`Reviews (${product.numReviews || 0})`}>
                        <ProductReviews
                            productId={product.productId}
                            averageRating={product.rating}
                            numReviews={product.numReviews}
                        />
                    </Tab>
                </Tabs>
            </div>

            <SimilarProducts productId={product.productId} />

            <ProductCarouselSection
                title="CUSTOMERS ALSO VIEWED"
                endpoint={`/api/v1/product/also-viewed/${product.productId}`}
            />

            <ProductCarouselSection
                title="RECOMMENDED FOR YOU"
                endpoint="/api/v1/product/recommended"
            />
        </div>
    );
};

export default ProductDetailPage;