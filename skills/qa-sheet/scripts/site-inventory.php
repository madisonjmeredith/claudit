<?php
// Read-only. Piped in, with php's cwd at the Magento root: bin/clinotty php < site-inventory.php
declare(strict_types=1);

use Magento\Framework\App\Bootstrap;
use Magento\Framework\App\ResourceConnection;

require getcwd() . '/app/bootstrap.php';
$om = Bootstrap::create(BP, $_SERVER)->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');

$resource = $om->get(ResourceConnection::class);
$db = $resource->getConnection();
$config = $om->get(\Magento\Framework\App\Config\ScopeConfigInterface::class);
$stores = $om->get(\Magento\Store\Model\StoreManagerInterface::class);
$deployment = $om->get(\Magento\Framework\App\DeploymentConfig::class);
$table = fn (string $name): string => $resource->getTableName($name);

$section = function (string $title, callable $body): void {
    echo "\n## $title\n";
    try {
        $body();
    } catch (\Throwable $e) {
        echo '  unavailable: ' . strtok($e->getMessage(), "\n") . "\n";
    }
};
$list = fn (array $items): string => $items ? implode(', ', $items) : 'none';
$clean = fn ($text): string => trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags((string) $text), ENT_QUOTES)));

$meta = $om->get(\Magento\Framework\App\ProductMetadataInterface::class);
echo "# Magento {$meta->getEdition()} {$meta->getVersion()}\n";

$active = array_filter($stores->getStores(), fn ($s) => $s->isActive());

$section('Stores', function () use ($active, $config, $om) {
    $themes = $om->get(\Magento\Theme\Model\ResourceModel\Theme\CollectionFactory::class)->create();
    foreach ($active as $store) {
        $theme = $themes->getItemById($config->getValue('design/theme/theme_id', 'store', $store->getId()));
        printf("- %d %s: \"%s\" (website %s)  %s  theme %s\n", $store->getId(), $store->getCode(), $store->getName(),
            $store->getWebsite()->getCode(), $store->getBaseUrl(), $theme ? $theme->getThemePath() : 'unknown');
    }
});

$section('Settings locked by env.php or config.php (this copy only; values hidden unless on/off)', function () use ($deployment, $db, $table) {
    $saved = [];
    foreach ($db->fetchAll("SELECT path, value FROM {$table('core_config_data')} WHERE value IN ('0', '1')") as $row) {
        $saved[$row['path']][$row['value']] = true;
    }
    $walk = function ($node, string $path) use (&$walk, $saved) {
        if (is_array($node)) {
            foreach ($node as $key => $child) {
                $walk($child, $path === '' ? (string) $key : "$path/$key");
            }
            return;
        }
        if (preg_match('#/(web|design)/#', $path)) {
            return;
        }
        $value = in_array((string) $node, ['0', '1'], true) ? (string) $node : '(set)';
        $under = implode(' and ', array_keys($saved[preg_replace('#^(default|(websites|stores)/[^/]+)/#', '', $path)] ?? []));
        echo "- $path = $value" . ($value !== '(set)' && $under !== '' && $under !== $value ? "  (saved in the database: $under)" : '') . "\n";
    };
    $walk($deployment->get('system') ?? [], '');
});

$section('Active payment methods and carriers', function () use ($active, $config, $clean, $db, $table, $deployment) {
    $saved = array_flip($db->fetchCol("SELECT DISTINCT SUBSTRING_INDEX(path, '/', 2) FROM {$table('core_config_data')}
        WHERE path LIKE 'payment/%' OR path LIKE 'carriers/%'"));
    foreach ($active as $store) {
        foreach (['payment' => 'payment', 'carriers' => 'shipping'] as $path => $label) {
            echo "- {$store->getCode()} $label: ";
            $out = $untouched = [];
            foreach ((array) $config->getValue($path, 'store', $store->getId()) as $code => $values) {
                if (is_array($values) && !empty($values['active'])) {
                    if (!isset($saved["$path/$code"]) && !$deployment->get("system/default/$path/$code") && $code !== 'free') {
                        $untouched[] = $code;
                        continue;
                    }
                    $out[] = $code . ' "' . $clean($values['title'] ?? '') . '"'
                        . (isset($values['name']) ? ' / "' . $clean($values['name']) . '"' : '');
                }
            }
            echo ($out ? implode('; ', $out) : 'none') . "\n";
            if ($untouched) {
                echo '    on by default with no settings saved, so probably never set up: '
                    . implode(', ', array_slice($untouched, 0, 4)) . (count($untouched) > 4 ? ' and ' . (count($untouched) - 4) . ' more' : '') . "\n";
            }
        }
    }
});

$section('Feature settings', function () use ($active, $config) {
    $paths = [
        'guest checkout' => 'checkout/options/guest_checkout',
        'go to cart after adding' => 'checkout/cart/redirect_to_cart',
        'multiple addresses' => 'multishipping/options/checkout_multiple',
        'minimum order' => 'sales/minimum_order/active',
        'order comments/gift messages' => 'sales/gift_options/allow_order',
        'reorder' => 'sales/reorder/allow',
        'wish list' => 'wishlist/general/active',
        'reviews' => 'catalog/review/active',
        'email to a friend' => 'sendfriend/email/enabled',
        'newsletter' => 'newsletter/general/active',
        'contact form' => 'contact/contact/enabled',
        'contact form sends to' => 'contact/email/recipient_email',
        'account email confirmation' => 'customer/create_account/confirm',
        'persistent cart' => 'persistent/options/enabled',
        'listing modes' => 'catalog/frontend/list_mode',
        'per page (grid)' => 'catalog/frontend/grid_per_page_values',
        'default sort' => 'catalog/frontend/default_sort_by',
        'show out of stock' => 'cataloginventory/options/show_out_of_stock',
        'back in stock alerts' => 'catalog/productalert/allow_stock',
        'currencies' => 'currency/options/allow',
        'outgoing email off' => 'system/smtp/disable',
        'GA4/GTM (core)' => 'google/gtag/analytics4/active',
        'search robots' => 'design/search_engine_robots/default_robots',
        'store email' => 'trans_email/ident_general/email',
    ];
    foreach ($paths as $label => $path) {
        $values = [];
        foreach ($active as $store) {
            $values[$store->getCode()] = $config->getValue($path, 'store', $store->getId());
        }
        $shown = count(array_unique(array_map('strval', $values))) === 1
            ? var_export(reset($values), true)
            : implode('; ', array_map(fn ($k, $v) => "$k " . var_export($v, true), array_keys($values), $values));
        echo "- $label: $shown  [$path]\n";
    }
});

$eav = $om->get(\Magento\Eav\Model\Config::class);
$setNames = $db->fetchPairs($db->select()->from($table('eav_attribute_set'), ['attribute_set_id', 'attribute_set_name']));

foreach ($active as $store) {
    $section("Products in {$store->getCode()} (enabled and visible)", function () use ($store, $om, $db, $table, $setNames, $list) {
        $make = function () use ($store, $om) {
            return $om->create(\Magento\Catalog\Model\ResourceModel\Product\Collection::class)
                ->setStoreId($store->getId())->addStoreFilter($store->getId())
                ->addAttributeToSelect(['name', 'url_key'])
                ->addAttributeToFilter('status', 1)
                ->addAttributeToFilter('visibility', ['in' => [2, 3, 4]]);
        };
        $rows = $db->fetchAll($make()->getSelect());
        $ids = array_column($rows, 'entity_id');
        echo count($rows) . " products\n";
        if (!$ids) {
            return;
        }
        $stock = $db->fetchPairs($db->select()->from($table('cataloginventory_stock_status'), ['product_id', 'stock_status'])
            ->where('product_id IN (?)', $ids)->where('website_id IN (0, ?)', (int) $store->getWebsiteId()));
        $price = $db->fetchAssoc($db->select()->from($table('catalog_product_index_price'), ['entity_id', 'price', 'final_price', 'tier_price'])
            ->where('entity_id IN (?)', $ids)->where('website_id = ?', (int) $store->getWebsiteId())->where('customer_group_id = 0'));
        $groups = $sale = $tier = $out = $free = [];
        $sets = array_count_values(array_map(fn ($r) => $setNames[$r['attribute_set_id']] ?? '?', $rows));
        arsort($sets);
        foreach ($rows as $row) {
            $id = $row['entity_id'];
            $inStock = (int) ($stock[$id] ?? 0) === 1;
            $key = $row['type_id'] . ((int) $row['has_options'] && $row['type_id'] === 'simple' ? ' with custom options' : '');
            $groups[$key]['count'] = ($groups[$key]['count'] ?? 0) + 1;
            if ($inStock) {
                $groups[$key]['samples'][$setNames[$row['attribute_set_id']] ?? '?'] ??= $id;
            }
            if (!$inStock) {
                $out[] = $id;
            }
            $p = $price[$id] ?? null;
            if ($p && (float) $p['final_price'] < (float) $p['price']) {
                $sale[] = $id;
            }
            if ($p && $p['tier_price'] !== null) {
                $tier[] = $id;
            }
            if ($p && (float) $p['final_price'] == 0.0 && $row['type_id'] === 'simple') {
                $free[] = $id;
            }
        }
        foreach ($groups as &$group) {
            $group['samples'] = array_slice(array_intersect_key(array_replace($sets, $group['samples'] ?? []), $group['samples'] ?? []), 0, 6);
        }
        unset($group);
        $need = array_merge(...array_values(array_map(fn ($g) => array_values($g['samples']), $groups)));
        foreach ([$sale, $tier, $out, $free] as $bucket) {
            $need = array_merge($need, array_slice($bucket, 0, 3));
        }
        $names = [];
        foreach ($make()->addIdFilter($need ?: [0]) as $product) {
            $names[$product->getId()] = sprintf('%s "%s" /%s', $product->getSku(), $product->getName(), $product->getUrlKey());
        }
        $show = fn (array $bucket): string => $list(array_map(fn ($id) => $names[$id] ?? "#$id", array_slice($bucket, 0, 3)));
        foreach ($groups as $key => $group) {
            echo "- $key: {$group['count']}\n";
            foreach ($group['samples'] as $set => $id) {
                echo "    e.g. ($set) " . ($names[$id] ?? "#$id") . "\n";
            }
        }
        echo '- attribute sets: ' . implode('; ', array_map(fn ($k, $v) => "$k ($v)", array_keys($sets), $sets)) . "\n";
        echo '- on sale: ' . count($sale) . '  ' . $show($sale) . "\n";
        echo '- quantity pricing: ' . count($tier) . '  ' . $show($tier) . "\n";
        echo '- out of stock: ' . count($out) . '  ' . $show($out) . "\n";
        echo '- price of 0: ' . count($free) . '  ' . $show($free) . "\n";
    });
}

$section('Custom option titles (most common)', function () use ($db, $table) {
    $rows = $db->fetchAll("SELECT t.title, o.type, o.is_require, COUNT(DISTINCT o.product_id) AS n
        FROM {$table('catalog_product_option')} o
        JOIN {$table('catalog_product_option_title')} t ON t.option_id = o.option_id AND t.store_id = 0
        GROUP BY t.title, o.type, o.is_require ORDER BY n DESC LIMIT 25");
    foreach ($rows as $r) {
        echo "- \"{$r['title']}\" ({$r['type']}" . ($r['is_require'] ? ', required' : '') . "): {$r['n']} products\n";
    }
    echo $rows ? '' : "none\n";
});

$section('Attributes shoppers see', function () use ($om, $list) {
    $attributes = $om->create(\Magento\Catalog\Model\ResourceModel\Product\Attribute\Collection::class);
    $by = ['filter' => [], 'sort' => [], 'spec table' => [], 'compare' => [], 'configurable swatch' => []];
    foreach ($attributes as $a) {
        $label = $a->getFrontendLabel() ?: $a->getAttributeCode();
        $a->getIsFilterable() && $by['filter'][] = $label;
        $a->getUsedForSortBy() && $by['sort'][] = $label;
        $a->getIsVisibleOnFront() && $by['spec table'][] = $label;
        $a->getIsComparable() && $by['compare'][] = $label;
        str_contains((string) $a->getData('additional_data'), 'swatch_input_type') && $by['configurable swatch'][] = $label;
    }
    foreach ($by as $use => $labels) {
        echo "- $use: " . $list($labels) . "\n";
    }
});

foreach ($active as $store) {
    $section("Categories in {$store->getCode()} (top two levels)", function () use ($store, $om, $list) {
        $root = $store->getRootCategoryId();
        $categories = $om->create(\Magento\Catalog\Model\ResourceModel\Category\Collection::class)
            ->setStoreId($store->getId())
            ->addAttributeToSelect(['name', 'is_active', 'include_in_menu', 'display_mode', 'description', 'image', 'url_path', 'landing_page'])
            ->addFieldToFilter('path', ['like' => "1/$root/%"])->setOrder('position', 'ASC');
        $categories->setLoadProductCount(true);
        $children = $counts = [];
        foreach ($categories as $c) {
            $children[$c->getParentId()][] = $c;
            $counts[$c->getLevel()] = ($counts[$c->getLevel()] ?? 0) + 1;
        }
        $line = function ($c) use (&$children): string {
            $notes = array_filter([
                $c->getIsActive() ? '' : 'OFF',
                $c->getIncludeInMenu() ? '' : 'not in menu',
                in_array($c->getDisplayMode(), ['PAGE', 'PRODUCTS_AND_PAGE'], true) ? strtolower($c->getDisplayMode()) : '',
                $c->getDescription() ? '' : 'no description',
                $c->getIsActive() && $c->getIncludeInMenu() && !$c->getProductCount() && empty($children[$c->getId()]) ? 'EMPTY' : '',
            ]);
            return "{$c->getName()} (/{$c->getUrlPath()}, {$c->getProductCount()} products"
                . (!empty($children[$c->getId()]) ? ', ' . count($children[$c->getId()]) . ' children' : '')
                . ($notes ? '; ' . implode(', ', $notes) : '') . ')';
        };
        foreach ($children[$root] ?? [] as $top) {
            echo '- ' . $line($top) . "\n";
            $below = $children[$top->getId()] ?? [];
            foreach (array_slice($below, 0, 15) as $child) {
                echo '    - ' . $line($child) . "\n";
            }
            echo count($below) > 15 ? '    - and ' . (count($below) - 15) . " more\n" : '';
        }
        ksort($counts);
        echo 'Categories per level: ' . $list(array_map(fn ($l, $n) => 'level ' . ($l - 1) . ": $n", array_keys($counts), $counts)) . "\n";
    });
}

$section('CMS pages', function () use ($db, $table, $resource) {
    $link = $db->tableColumnExists($table('cms_page_store'), 'row_id') ? 'row_id' : 'page_id';
    $rows = $db->fetchAll("SELECT p.identifier, p.title, p.is_active, GROUP_CONCAT(s.store_id ORDER BY s.store_id) AS stores,
            DATE(p.update_time) AS updated
        FROM {$table('cms_page')} p JOIN {$table('cms_page_store')} s ON s.$link = p.$link
        GROUP BY p.$link, p.identifier, p.title, p.is_active, p.update_time ORDER BY p.is_active DESC, p.identifier");
    foreach ($rows as $r) {
        echo "- /{$r['identifier']}  \"{$r['title']}\"  stores {$r['stores']}  updated {$r['updated']}" . ($r['is_active'] ? '' : '  (off)') . "\n";
    }
    echo "(store 0 is all stores)\n";
});

$section('CMS blocks that are on', function () use ($db, $table, $list) {
    echo $list($db->fetchCol("SELECT DISTINCT CONCAT('\"', title, '\" (', identifier, ')') FROM {$table('cms_block')} WHERE is_active = 1")) . "\n";
});

$section('Promotions running today', function () use ($db, $table, $list) {
    $current = 'is_active = 1 AND (from_date IS NULL OR from_date <= CURDATE()) AND (to_date IS NULL OR to_date >= CURDATE())';
    $rules = $db->fetchCol("SELECT CONCAT('\"', name, '\" ', CASE coupon_type WHEN 1 THEN '(automatic)' WHEN 2 THEN CONCAT('(code ',
            COALESCE((SELECT c.code FROM {$table('salesrule_coupon')} c WHERE c.rule_id = r.rule_id LIMIT 1), '?'), ')') ELSE '(generated codes)' END,
            ' on ', COALESCE((SELECT GROUP_CONCAT(w.code SEPARATOR ' + ') FROM {$table('salesrule_website')} rw
                JOIN {$table('store_website')} w ON w.website_id = rw.website_id WHERE rw.rule_id = r.rule_id), 'NO WEBSITE'),
            IF(EXISTS (SELECT 1 FROM {$table('salesrule_customer_group')} g WHERE g.rule_id = r.rule_id), '', ', NO CUSTOMER GROUPS: applies to nobody'))
        FROM {$table('salesrule')} r WHERE $current");
    echo '- cart price rules: ' . $list($rules) . "\n";
    echo '- catalog price rules: ' . $list($db->fetchCol("SELECT name FROM {$table('catalogrule')} WHERE $current")) . "\n";
});

$section('Form modules and their forms', function () use ($db, $resource, $list) {
    $found = false;
    foreach ($db->getTables('%form%') as $name) {
        if (preg_match('/customer_form_attribute|eav_form|_(value|data|log|submit|answer|result|message)s?$/', $name)) {
            continue;
        }
        $columns = array_keys($db->describeTable($name));
        $title = array_values(array_intersect(['title', 'name', 'form_name', 'code'], $columns))[0] ?? null;
        $count = (int) $db->fetchOne("SELECT COUNT(*) FROM `$name`");
        if (!$count) {
            continue;
        }
        $found = true;
        echo "- $name ($count rows)" . ($title ? ': ' . $list($db->fetchCol("SELECT `$title` FROM `$name` LIMIT 25")) : '') . "\n";
    }
    echo $found ? '' : "none\n";
});

$section('Modules that are not Magento core', function () use ($om) {
    $by = [];
    foreach ($om->get(\Magento\Framework\Module\ModuleListInterface::class)->getNames() as $name) {
        [$vendor, $module] = explode('_', $name, 2);
        $by[$vendor][] = $module;
    }
    unset($by['Magento']);
    ksort($by);
    foreach ($by as $vendor => $modules) {
        echo "- $vendor: " . implode(', ', $modules) . "\n";
    }
});

$section('Admin menu (screens that are not Magento core, by menu path)', function () use ($om, $clean) {
    $walk = function ($menu, array $trail) use (&$walk, $clean) {
        foreach ($menu as $item) {
            $path = [...$trail, $clean($item->getTitle())];
            $data = $item->toArray();
            $core = str_starts_with((string) ($data['module'] ?? $data['id'] ?? ''), 'Magento_') && str_starts_with((string) $data['id'], 'Magento_');
            if (!$core && $item->getAction()) {
                echo '- ' . implode(' > ', $path) . "\n";
            }
            $item->hasChildren() && $walk($item->getChildren(), $path);
        }
    };
    $walk($om->get(\Magento\Backend\Model\Menu\Config::class)->getMenu(), []);
});
