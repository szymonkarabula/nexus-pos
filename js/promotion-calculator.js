/**
 * ================================================
 * MODUŁ: Kalkulator Promocji (EuroPlatform Compatible)
 * ================================================
 * Obsługuje wszystkie typy promocji z EuroPlatform:
 * - Wielosztuki (multipack): 3+1 gratis, 4 za cenę 3
 * - Drugi za X% (second_discount): drugi za 50%
 * - Rabat na ilość (quantity_discount): 10% przy 5+ szt
 * - Procentowe (percentage): 20% rabatu
 * - Bundle (kombinacje): kup A+B, płać mniej
 * - MIX (mix_promotion): produkty z różnych grup
 * - Cena regularna (regular_price): stała cena promocyjna
 * - Najtańszy gratis (cheapest_free): najtańszy z X gratis
 */

const PromotionCalculator = (() => {
    'use strict';

    // Cache dla aktywnych promocji
    let cachedPromotions = [];
    let lastPromotionsUpdate = null;

    /**
     * Typy promocji obsługiwane przez EuroPlatform
     */
    const PROMOTION_TYPES = {
        MULTIPACK: 'multipack',           // 3+1, 4 za cenę 3
        SECOND_DISCOUNT: 'second_discount', // Drugi za 50%
        QUANTITY_DISCOUNT: 'quantity_discount', // 10% przy 5+ szt
        PERCENTAGE: 'percentage',         // Stały % rabatu
        BUNDLE: 'bundle',                 // Kup A+B = rabat
        MIX_PROMOTION: 'mix_promotion',   // Produkty z grup
        REGULAR_PRICE: 'regular_price',   // Stała cena promocyjna
        CHEAPEST_FREE: 'cheapest_free',   // Najtańszy z X gratis
        FIXED_PRICE: 'fixed_price',       // Zestaw za stałą cenę
        LOYALTY_ONLY: 'loyalty_only'      // Tylko z kartą
    };

    /**
     * Główna funkcja obliczająca promocje dla całego koszyka
     * @param {Array} cartItems - Pozycje w koszyku [{product, quantity}]
     * @param {Array} promotions - Lista aktywnych promocji
     * @param {Object} options - Opcje {loyaltyCard, settings}
     * @returns {Object} {items, totalDiscount, appliedPromotions}
     */
    function calculateCartPromotions(cartItems, promotions, options = {}) {
        if (!cartItems || cartItems.length === 0) {
            return {
                items: [],
                totalDiscount: 0,
                appliedPromotions: [],
                originalTotal: 0,
                finalTotal: 0
            };
        }

        const hasLoyaltyCard = !!options.loyaltyCard;
        
        // Filtruj i sortuj promocje (najwyższy priorytet najpierw)
        const activePromotions = (promotions || [])
            .filter(p => isPromotionActive(p, hasLoyaltyCard))
            .sort((a, b) => (b.priority || 0) - (a.priority || 0));

        // Oblicz oryginalną sumę
        const originalTotal = cartItems.reduce((sum, item) => {
            const price = getItemPrice(item);
            const qty = item.quantity || 1;
            return sum + (price * qty);
        }, 0);

        // Najpierw obsłuż promocje grupowe (MIX, BUNDLE, CHEAPEST_FREE)
        let processedItems = [...cartItems];
        let groupPromotionsApplied = [];
        
        // Obsłuż promocje MIX
        const mixPromotions = activePromotions.filter(p => p.type === PROMOTION_TYPES.MIX_PROMOTION);
        for (const mixPromo of mixPromotions) {
            const mixResult = applyMixPromotion(processedItems, mixPromo);
            if (mixResult.applied) {
                processedItems = mixResult.items;
                groupPromotionsApplied.push({
                    promotion: mixPromo,
                    discount: mixResult.discount
                });
            }
        }

        // Obsłuż promocje BUNDLE
        const bundlePromotions = activePromotions.filter(p => p.type === PROMOTION_TYPES.BUNDLE);
        for (const bundlePromo of bundlePromotions) {
            const bundleResult = applyBundlePromotion(processedItems, bundlePromo);
            if (bundleResult.applied) {
                processedItems = bundleResult.items;
                groupPromotionsApplied.push({
                    promotion: bundlePromo,
                    discount: bundleResult.discount
                });
            }
        }

        // Obsłuż promocje CHEAPEST_FREE
        const cheapestFreePromotions = activePromotions.filter(p => p.type === PROMOTION_TYPES.CHEAPEST_FREE);
        for (const cfPromo of cheapestFreePromotions) {
            const cfResult = applyCheapestFreePromotion(processedItems, cfPromo);
            if (cfResult.applied) {
                processedItems = cfResult.items;
                groupPromotionsApplied.push({
                    promotion: cfPromo,
                    discount: cfResult.discount
                });
            }
        }

        // Teraz obsłuż promocje pojedyncze dla każdej pozycji
        const resultItems = processedItems.map(item => {
            // Jeśli już ma zastosowaną promocję grupową, pomiń
            if (item._groupPromoApplied) {
                return item;
            }

            const singlePromotions = activePromotions.filter(p => 
                !['mix_promotion', 'bundle', 'cheapest_free'].includes(p.type)
            );

            const promoResult = calculateItemPromotion(item, singlePromotions, processedItems, hasLoyaltyCard);
            
            return {
                ...item,
                originalPrice: getItemPrice(item),
                promotionalPrice: promoResult.finalPrice,
                promotionalDiscount: promoResult.discount,
                promotionApplied: promoResult.promotionApplied,
                promotionDetails: promoResult.details,
                lineTotal: promoResult.finalPrice * (item.quantity || 1),
                lineTotalOriginal: getItemPrice(item) * (item.quantity || 1),
                lineDiscount: promoResult.discount * (item.quantity || 1)
            };
        });

        // Oblicz sumy
        const finalTotal = resultItems.reduce((sum, item) => sum + (item.lineTotal || 0), 0);
        const totalDiscount = originalTotal - finalTotal;

        // Zbierz wszystkie zastosowane promocje
        const allAppliedPromotions = [
            ...groupPromotionsApplied,
            ...resultItems
                .filter(item => item.promotionApplied)
                .map(item => ({
                    promotion: item.promotionApplied,
                    discount: item.lineDiscount,
                    productName: item.product?.Nazwa
                }))
        ];

        return {
            items: resultItems,
            totalDiscount: roundPrice(totalDiscount),
            appliedPromotions: allAppliedPromotions,
            originalTotal: roundPrice(originalTotal),
            finalTotal: roundPrice(finalTotal),
            hasLoyaltyCard
        };
    }

    /**
     * Oblicza promocję dla pojedynczej pozycji
     */
    function calculateItemPromotion(item, promotions, allCartItems, hasLoyaltyCard) {
        const basePrice = getItemPrice(item);
        const quantity = item.quantity || 1;

        if (!promotions || promotions.length === 0) {
            return {
                finalPrice: basePrice,
                discount: 0,
                promotionApplied: null,
                details: null
            };
        }

        // Znajdź najlepszą promocję dla tego produktu
        const applicablePromotions = promotions.filter(promo => 
            isPromotionApplicableToItem(promo, item, allCartItems, hasLoyaltyCard)
        );

        if (applicablePromotions.length === 0) {
            return {
                finalPrice: basePrice,
                discount: 0,
                promotionApplied: null,
                details: null
            };
        }

        // Użyj promocji o najwyższym priorytecie (lub dającej największy rabat)
        let bestResult = { finalPrice: basePrice, discount: 0, details: null };
        let bestPromotion = null;

        for (const promo of applicablePromotions) {
            const config = parseConfig(promo.config);
            let result;

            switch (promo.type) {
                case PROMOTION_TYPES.MULTIPACK:
                    result = calculateMultipack(basePrice, quantity, config);
                    break;
                case PROMOTION_TYPES.SECOND_DISCOUNT:
                    result = calculateSecondDiscount(basePrice, quantity, config);
                    break;
                case PROMOTION_TYPES.QUANTITY_DISCOUNT:
                    result = calculateQuantityDiscount(basePrice, quantity, config);
                    break;
                case PROMOTION_TYPES.PERCENTAGE:
                    result = calculatePercentageDiscount(basePrice, quantity, config);
                    break;
                case PROMOTION_TYPES.REGULAR_PRICE:
                case PROMOTION_TYPES.FIXED_PRICE:
                    result = calculateFixedPrice(basePrice, quantity, config);
                    break;
                default:
                    result = { finalPrice: basePrice, discount: 0, details: null };
            }

            // Wybierz promocję dającą największy rabat
            if (result.discount > bestResult.discount) {
                bestResult = result;
                bestPromotion = promo;
            }
        }

        return {
            ...bestResult,
            promotionApplied: bestPromotion
        };
    }

    /**
     * WIELOSZTUKI (MULTIPACK)
     * Przykład: Kup 3, weź 4 (4. za 1gr) lub Kup 2, weź 3 (3. gratis)
     * Config: { buy: 3, get: 1, price_for_get: 0.01 } lub { buy: 2, get: 1, price_for_get: 0 }
     */
    function calculateMultipack(basePrice, quantity, config) {
        const buy = config.buy || config.required_quantity || 1;
        const get = config.get || config.free_quantity || 1;
        const priceForGet = config.price_for_get ?? config.free_price ?? 0.01;
        const packSize = buy + get;

        if (quantity < buy) {
            return { finalPrice: basePrice, discount: 0, details: null };
        }

        const fullPacks = Math.floor(quantity / packSize);
        const remainder = quantity % packSize;

        // Cena za pełny pakiet: buy sztuk po pełnej cenie + get sztuk po promocyjnej
        const packPrice = (buy * basePrice) + (get * priceForGet);
        
        // Reszta po pełnej cenie (chyba że >= buy, wtedy częściowa promocja)
        let remainderPrice = 0;
        if (remainder >= buy) {
            // Wystarczy na częściową promocję
            const partialGet = remainder - buy;
            remainderPrice = (buy * basePrice) + (partialGet * priceForGet);
        } else {
            remainderPrice = remainder * basePrice;
        }

        const totalPrice = (fullPacks * packPrice) + remainderPrice;
        const avgPrice = totalPrice / quantity;
        const discount = basePrice - avgPrice;

        return {
            finalPrice: roundPrice(avgPrice),
            discount: roundPrice(discount),
            details: {
                type: 'multipack',
                description: `Kup ${buy}, ${get > 1 ? `weź ${get}` : 'weź 1'} za ${priceForGet.toFixed(2)} zł`,
                packs: fullPacks,
                packSize,
                savings: roundPrice((fullPacks * get * (basePrice - priceForGet)))
            }
        };
    }

    /**
     * DRUGI ZA X% (SECOND_DISCOUNT)
     * Przykład: Drugi produkt za 50% ceny
     * Config: { discount_percent: 50 }
     */
    function calculateSecondDiscount(basePrice, quantity, config) {
        const discountPercent = config.discount_percent || config.discount_second || 50;

        if (quantity < 2) {
            return { finalPrice: basePrice, discount: 0, details: null };
        }

        const pairs = Math.floor(quantity / 2);
        const remainder = quantity % 2;
        const secondPrice = basePrice * (1 - discountPercent / 100);

        const pairPrice = basePrice + secondPrice;
        const totalPrice = (pairs * pairPrice) + (remainder * basePrice);
        const avgPrice = totalPrice / quantity;
        const discount = basePrice - avgPrice;

        return {
            finalPrice: roundPrice(avgPrice),
            discount: roundPrice(discount),
            details: {
                type: 'second_discount',
                description: `Drugi za ${discountPercent}% ceny`,
                pairs,
                secondPrice: roundPrice(secondPrice)
            }
        };
    }

    /**
     * RABAT NA ILOŚĆ (QUANTITY_DISCOUNT)
     * Przykład: 10% rabatu przy zakupie 5+ sztuk
     * Config: { min_quantity: 5, discount_percent: 10 }
     */
    function calculateQuantityDiscount(basePrice, quantity, config) {
        const minQuantity = config.min_quantity || config.threshold_quantity || 1;
        const discountPercent = config.discount_percent || config.discount_value || 0;

        if (quantity < minQuantity) {
            return { finalPrice: basePrice, discount: 0, details: null };
        }

        const discount = basePrice * (discountPercent / 100);
        const finalPrice = basePrice - discount;

        return {
            finalPrice: roundPrice(finalPrice),
            discount: roundPrice(discount),
            details: {
                type: 'quantity_discount',
                description: `${discountPercent}% rabatu przy ${minQuantity}+ szt`
            }
        };
    }

    /**
     * RABAT PROCENTOWY (PERCENTAGE)
     * Config: { discount_percent: 20 }
     */
    function calculatePercentageDiscount(basePrice, quantity, config) {
        const discountPercent = config.discount_percent || config.discount || 0;
        const discount = basePrice * (discountPercent / 100);
        const finalPrice = basePrice - discount;

        return {
            finalPrice: roundPrice(finalPrice),
            discount: roundPrice(discount),
            details: {
                type: 'percentage',
                description: `${discountPercent}% rabatu`
            }
        };
    }

    /**
     * STAŁA CENA PROMOCYJNA (REGULAR_PRICE / FIXED_PRICE)
     * Config: { promo_price: 9.99 }
     */
    function calculateFixedPrice(basePrice, quantity, config) {
        const promoPrice = config.promo_price || config.fixed_price || config.price || basePrice;

        if (promoPrice >= basePrice) {
            return { finalPrice: basePrice, discount: 0, details: null };
        }

        const discount = basePrice - promoPrice;

        return {
            finalPrice: roundPrice(promoPrice),
            discount: roundPrice(discount),
            details: {
                type: 'fixed_price',
                description: `Cena promocyjna: ${promoPrice.toFixed(2)} zł`
            }
        };
    }

    /**
     * PROMOCJA MIX (MIX_PROMOTION)
     * Kup produkty z różnych grup = rabat
     * Config: { groups: [{eans: [...], name: "Napoje"}], min_from_group: 1, discount_percent: 15 }
     */
    function applyMixPromotion(cartItems, promotion) {
        const config = parseConfig(promotion.config);
        const groups = config.groups || [];
        const minFromGroup = config.min_from_group || 1;
        const discountPercent = config.discount_percent || config.discount_value || 0;
        const discountType = config.discount_type || 'percent';

        if (groups.length === 0) {
            return { applied: false, items: cartItems, discount: 0 };
        }

        // Sprawdź czy każda grupa ma wystarczającą liczbę produktów
        const groupSatisfaction = groups.map(group => {
            const groupEans = group.eans || group.products || [];
            const itemsInGroup = cartItems.filter(item => {
                const ean = item.product?.Kod_EAN || '';
                return groupEans.includes(ean);
            });
            const totalQty = itemsInGroup.reduce((sum, i) => sum + (i.quantity || 1), 0);
            return {
                group,
                satisfied: totalQty >= minFromGroup,
                items: itemsInGroup,
                totalQty
            };
        });

        const allSatisfied = groupSatisfaction.every(g => g.satisfied);
        if (!allSatisfied) {
            return { applied: false, items: cartItems, discount: 0 };
        }

        // Zastosuj rabat do produktów z grup
        let totalDiscount = 0;
        const updatedItems = cartItems.map(item => {
            const ean = item.product?.Kod_EAN || '';
            const isInAnyGroup = groups.some(g => (g.eans || g.products || []).includes(ean));
            
            if (isInAnyGroup && !item._groupPromoApplied) {
                const basePrice = getItemPrice(item);
                const discount = discountType === 'percent' 
                    ? basePrice * (discountPercent / 100)
                    : (config.discount_amount || 0);
                const finalPrice = basePrice - discount;
                totalDiscount += discount * (item.quantity || 1);

                return {
                    ...item,
                    _groupPromoApplied: true,
                    promotionalPrice: roundPrice(finalPrice),
                    promotionalDiscount: roundPrice(discount),
                    promotionApplied: promotion,
                    promotionDetails: {
                        type: 'mix_promotion',
                        description: `Promocja MIX: ${discountPercent}% rabatu`
                    },
                    lineTotal: roundPrice(finalPrice * (item.quantity || 1)),
                    lineDiscount: roundPrice(discount * (item.quantity || 1))
                };
            }
            return item;
        });

        return {
            applied: totalDiscount > 0,
            items: updatedItems,
            discount: roundPrice(totalDiscount)
        };
    }

    /**
     * PROMOCJA BUNDLE (KOMBINACJA)
     * Kup produkty A i B razem = rabat
     * Config: { required_products: [ean1, ean2], discount_percent: 15 }
     */
    function applyBundlePromotion(cartItems, promotion) {
        const config = parseConfig(promotion.config);
        const requiredProducts = config.required_products || config.bundle_products || [];
        const discountPercent = config.discount_percent || config.bundle_discount || 0;

        if (requiredProducts.length === 0) {
            return { applied: false, items: cartItems, discount: 0 };
        }

        // Sprawdź czy wszystkie wymagane produkty są w koszyku
        const cartEans = cartItems.map(i => i.product?.Kod_EAN).filter(Boolean);
        const allPresent = requiredProducts.every(ean => cartEans.includes(ean));

        if (!allPresent) {
            return { applied: false, items: cartItems, discount: 0 };
        }

        // Zastosuj rabat do produktów z bundle
        let totalDiscount = 0;
        const updatedItems = cartItems.map(item => {
            const ean = item.product?.Kod_EAN || '';
            const isInBundle = requiredProducts.includes(ean);
            
            if (isInBundle && !item._groupPromoApplied) {
                const basePrice = getItemPrice(item);
                const discount = basePrice * (discountPercent / 100);
                const finalPrice = basePrice - discount;
                totalDiscount += discount * (item.quantity || 1);

                return {
                    ...item,
                    _groupPromoApplied: true,
                    promotionalPrice: roundPrice(finalPrice),
                    promotionalDiscount: roundPrice(discount),
                    promotionApplied: promotion,
                    promotionDetails: {
                        type: 'bundle',
                        description: `Pakiet: ${discountPercent}% rabatu`
                    },
                    lineTotal: roundPrice(finalPrice * (item.quantity || 1)),
                    lineDiscount: roundPrice(discount * (item.quantity || 1))
                };
            }
            return item;
        });

        return {
            applied: totalDiscount > 0,
            items: updatedItems,
            discount: roundPrice(totalDiscount)
        };
    }

    /**
     * NAJTAŃSZY GRATIS (CHEAPEST_FREE)
     * Kup X produktów, najtańszy gratis
     * Config: { min_quantity: 3, max_free: 1 }
     */
    function applyCheapestFreePromotion(cartItems, promotion) {
        const config = parseConfig(promotion.config);
        const productEans = parseProductEans(promotion);
        const minQuantity = config.min_quantity || 3;
        const maxFree = config.max_free || 1;

        // Znajdź produkty objęte promocją
        const eligibleItems = cartItems.filter(item => {
            if (productEans.length === 0) return true; // Wszystkie produkty
            const ean = item.product?.Kod_EAN || '';
            return productEans.includes(ean);
        });

        const totalQty = eligibleItems.reduce((sum, i) => sum + (i.quantity || 1), 0);

        if (totalQty < minQuantity) {
            return { applied: false, items: cartItems, discount: 0 };
        }

        // Posortuj po cenie rosnąco i znajdź najtańsze
        const sortedItems = [...eligibleItems].sort((a, b) => 
            getItemPrice(a) - getItemPrice(b)
        );

        // Ile produktów gratis?
        const setsOfPromo = Math.floor(totalQty / minQuantity);
        const freeCount = Math.min(setsOfPromo * maxFree, sortedItems.length);

        let totalDiscount = 0;
        let freeApplied = 0;

        const updatedItems = cartItems.map(item => {
            if (freeApplied >= freeCount) return item;
            
            const ean = item.product?.Kod_EAN || '';
            const isEligible = productEans.length === 0 || productEans.includes(ean);
            
            if (isEligible && !item._groupPromoApplied) {
                // Sprawdź czy to jeden z najtańszych
                const itemIndex = sortedItems.findIndex(si => 
                    si.product?.Kod_EAN === ean || si.product?.Id_Towaru === item.product?.Id_Towaru
                );
                
                if (itemIndex !== -1 && itemIndex < freeCount) {
                    const basePrice = getItemPrice(item);
                    freeApplied++;
                    totalDiscount += basePrice;

                    return {
                        ...item,
                        _groupPromoApplied: true,
                        promotionalPrice: 0,
                        promotionalDiscount: basePrice,
                        promotionApplied: promotion,
                        promotionDetails: {
                            type: 'cheapest_free',
                            description: 'Najtańszy GRATIS!'
                        },
                        lineTotal: 0,
                        lineDiscount: roundPrice(basePrice * (item.quantity || 1))
                    };
                }
            }
            return item;
        });

        return {
            applied: totalDiscount > 0,
            items: updatedItems,
            discount: roundPrice(totalDiscount)
        };
    }

    /**
     * Sprawdza czy promocja jest aktywna
     */
    function isPromotionActive(promotion, hasLoyaltyCard = false) {
        if (!promotion) return false;
        if (!promotion.is_active && promotion.is_active !== 1) return false;

        const now = new Date();
        if (promotion.start_date && new Date(promotion.start_date) > now) return false;
        if (promotion.end_date && new Date(promotion.end_date) < now) return false;

        // Sprawdź czy wymaga karty lojalnościowej
        if (promotion.requires_loyalty_card && !hasLoyaltyCard) return false;
        if (promotion.type === PROMOTION_TYPES.LOYALTY_ONLY && !hasLoyaltyCard) return false;

        return true;
    }

    /**
     * Sprawdza czy promocja jest zastosowalna do produktu
     */
    function isPromotionApplicableToItem(promotion, item, allCartItems, hasLoyaltyCard) {
        if (!isPromotionActive(promotion, hasLoyaltyCard)) return false;

        const productEans = parseProductEans(promotion);
        const productIds = parseProductIds(promotion);
        const categoryIds = parseCategoryIds(promotion);

        const itemEan = item.product?.Kod_EAN || '';
        const itemId = item.product?.Id_Towaru || item.product?.Kod_PLU || '';
        const itemCategory = item.product?.Asortyment || item.product?.Kategoria || '';

        // Jeśli promocja ma zdefiniowane produkty, sprawdź czy item pasuje
        if (productEans.length > 0 && !productEans.includes(itemEan)) return false;
        if (productIds.length > 0 && !productIds.includes(String(itemId))) return false;
        if (categoryIds.length > 0 && !categoryIds.includes(itemCategory)) return false;

        return true;
    }

    // ========== HELPER FUNCTIONS ==========

    function getItemPrice(item) {
        return item.product?.Cena_Brutto_Calculated || 
               item.product?.price || 
               item.price || 
               0;
    }

    function parseConfig(config) {
        if (!config) return {};
        if (typeof config === 'string') {
            try {
                return JSON.parse(config);
            } catch (e) {
                return {};
            }
        }
        return config;
    }

    function parseProductEans(promotion) {
        const raw = promotion.product_eans || promotion.eans || [];
        if (typeof raw === 'string') {
            try { return JSON.parse(raw); } catch { return []; }
        }
        return Array.isArray(raw) ? raw : [];
    }

    function parseProductIds(promotion) {
        const raw = promotion.product_ids || [];
        if (typeof raw === 'string') {
            try { return JSON.parse(raw).map(String); } catch { return []; }
        }
        return Array.isArray(raw) ? raw.map(String) : [];
    }

    function parseCategoryIds(promotion) {
        const raw = promotion.category_ids || promotion.categories || [];
        if (typeof raw === 'string') {
            try { return JSON.parse(raw); } catch { return []; }
        }
        return Array.isArray(raw) ? raw : [];
    }

    function roundPrice(value) {
        return Math.round(value * 100) / 100;
    }

    // ========== LEGACY API (backward compatibility) ==========

    function calculatePromotionalPrice(item, promotions, cartItems = []) {
        const result = calculateItemPromotion(item, promotions, cartItems, false);
        return {
            finalPrice: result.finalPrice,
            discount: result.discount,
            promotionApplied: result.promotionApplied,
            details: result.details
        };
    }

    function applyPromotionsToCart(cartItems, promotions) {
        const result = calculateCartPromotions(cartItems, promotions, {});
        return result.items;
    }

    // ========== PUBLIC API ==========

    return {
        // Główne API
        calculateCartPromotions,
        calculateItemPromotion,
        
        // Pojedyncze kalkulatory
        calculateMultipack,
        calculateSecondDiscount,
        calculateQuantityDiscount,
        calculatePercentageDiscount,
        calculateFixedPrice,
        
        // Promocje grupowe
        applyMixPromotion,
        applyBundlePromotion,
        applyCheapestFreePromotion,
        
        // Pomocnicze
        isPromotionActive,
        isPromotionApplicableToItem,
        
        // Legacy (backward compatibility)
        calculatePromotionalPrice,
        applyPromotionsToCart,
        isPromotionApplicable: isPromotionApplicableToItem,
        
        // Typy promocji
        PROMOTION_TYPES
    };
})();

// Eksportuj globalnie (przeglądarka)
if (typeof window !== 'undefined') {
    window.PromotionCalculator = PromotionCalculator;
}

// Eksport dla Node.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PromotionCalculator;
}
