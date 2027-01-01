<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Product;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\CashCheckout;
use App\Services\CatalogService;
use App\Services\InventoryService;
use App\Services\RetailLedger;
use App\Support\Exact;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use App\TaxMode;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use RuntimeException;

class DemoShopSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        if (! app()->environment('local', 'testing') || ! in_array(config('app.env'), ['local', 'testing'], true)) {
            throw new RuntimeException('Demo seeding is restricted to local and testing environments.');
        }

        DB::transaction(function (): void {
            DB::table('platform_controls')->where('key', 'bootstrap')->lockForUpdate()->firstOrFail();
            if (Tenant::query()->exists() || User::query()->exists()) {
                throw new RuntimeException('Demo seeding requires a fresh disposable database without shops or users.');
            }

            $this->seedAbdiPumps();
            $this->seedSelamHardware();
        });
    }

    private function seedAbdiPumps(): void
    {
        $tenant = Tenant::query()->updateOrCreate(
            ['slug' => 'abdi-pumps'],
            [
                'name' => 'Abdi Pump & Machinery',
                'description' => 'Water pumps, submersibles, and irrigation machinery in Merkato, Addis Ababa.',
                'category' => 'Machinery & Pumps',
                'phone' => '+251 900 000 001',
                'email' => 'abdi@sukachin.test',
                'address' => 'Merkato, Addis Ababa',
                'working_hours' => [
                    'Mon-Fri' => '8:00 - 18:00',
                    'Sat' => '8:30 - 13:00',
                    'Sun' => 'closed',
                ],
                'status' => 'active',
                'tax_mode' => TaxMode::Vat15->value,
                'tax_rate' => 15,
                'tax_inclusive' => false,
                'default_target_markup' => 13,
                'is_public_in_directory' => true,
            ],
        );

        $this->assignDemoPlan($tenant);

        app(TenantContext::class)->runForTenant($tenant, function () use ($tenant): void {
            $this->seedAbdiPumpsData($tenant);
        });
    }

    private function seedAbdiPumpsData(Tenant $tenant): void
    {
        $owner = $this->seedStaff(
            $tenant,
            [
                'name' => 'Abdi Bekele',
                'username' => 'abdi',
                'email' => 'owner@abdi-pumps.local',
                'phone' => '+251 900 000 001',
                'role' => 'owner',
            ],
            [
                ['name' => 'Getachew Assefa', 'email' => 'manager@abdi-pumps.local', 'role' => 'manager'],
                ['name' => 'Marta Girma', 'email' => 'cashier@abdi-pumps.local', 'role' => 'cashier'],
                ['name' => 'Yonas Tesfaye', 'email' => 'store@abdi-pumps.local', 'role' => 'storekeeper'],
            ],
        );

        $supplier = Supplier::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'name' => 'Zhejiang Shengjie Pump Co.'],
            [
                'contact_person' => 'Li Wei',
                'phone' => '+86 000 0000 0000',
                'email' => 'sales@zjshengjie.test',
                'address' => 'Wenling, Zhejiang, China',
            ],
        );

        $pumps = Category::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'slug' => 'water-pumps'],
            ['name' => 'Water Pumps', 'description' => 'Submersible and surface pumps.'],
        );

        $irrigation = Category::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'slug' => 'irrigation'],
            ['name' => 'Irrigation', 'description' => 'Sprinklers, pipes, and fittings.'],
        );

        $products = [
            [
                'sku' => 'AP-QD3-001',
                'name' => 'QD 3 HP Submersible Pump',
                'category_id' => $pumps->id,
                'unit' => 'pcs',
                'selling_price' => 18900.00,
                'low_stock_threshold' => 4,
                'parameters_json' => [
                    'Horsepower' => '3 HP',
                    'Brand' => 'Pedrollo',
                    'Voltage' => '220V',
                ],
                'qty_received' => 12,
                'unit_purchase_cost' => 14200.00,
            ],
            [
                'sku' => 'AP-QDX15-001',
                'name' => 'QDX 1.5 HP Submersible Pump',
                'category_id' => $pumps->id,
                'unit' => 'pcs',
                'selling_price' => 11450.00,
                'low_stock_threshold' => 3,
                'parameters_json' => [
                    'Horsepower' => '1.5 HP',
                    'Brand' => 'Pedrollo',
                    'Voltage' => '220V',
                ],
                'qty_received' => 9,
                'unit_purchase_cost' => 8600.00,
            ],
            [
                'sku' => 'AP-4SPM1-001',
                'name' => '4SPM 1 HP Deep Well Pump',
                'category_id' => $pumps->id,
                'unit' => 'pcs',
                'selling_price' => 15600.00,
                'low_stock_threshold' => 3,
                'parameters_json' => [
                    'Horsepower' => '1 HP',
                    'Brand' => 'Grundfos',
                    'Voltage' => '380V',
                ],
                'qty_received' => 6,
                'unit_purchase_cost' => 12150.00,
            ],
        ];

        $this->seedProducts($tenant, $owner, $supplier, $products, 'Abdi Pump & Machinery, Merkato', ['received_date' => '2026-09-28', 'reference_no' => 'IMP-8891',
            'notes' => 'Initial pump shipment, sea freight plus customs clearing.', 'transport_total' => '4200', 'labor_total' => '1500']);

        $this->seedCustomer($tenant, 'Kidist Lemma', '+251 900 000 002', 2300.00);

        $this->seedCashSale($owner, 'AP-QD3-001', '1');

        Expense::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'title' => 'Shop rent - September', 'expense_date' => '2026-09-05'],
            ['category' => 'Rent', 'amount' => 8000.00, 'notes' => 'Merkato shop, monthly rent.'],
        );
    }

    private function seedSelamHardware(): void
    {
        $tenant = Tenant::query()->updateOrCreate(
            ['slug' => 'selam-shop'],
            [
                'name' => 'Selam Hardware & Mini-Mart',
                'description' => 'Everyday hardware, tools, and mini-mart goods in Bole, Addis Ababa.',
                'category' => 'Hardware & Retail',
                'phone' => '+251 900 000 003',
                'email' => 'selam@sukachin.test',
                'address' => 'Bole Medhanialem, Addis Ababa',
                'working_hours' => [
                    'Mon-Sat' => '7:30 - 20:30',
                    'Sun' => '9:00 - 14:00',
                ],
                'status' => 'active',
                'tax_mode' => TaxMode::Tot2->value,
                'tax_rate' => 2,
                'tax_inclusive' => false,
                'default_target_markup' => 20,
                'is_public_in_directory' => true,
            ],
        );

        $this->assignDemoPlan($tenant);

        app(TenantContext::class)->runForTenant($tenant, function () use ($tenant): void {
            $this->seedSelamHardwareData($tenant);
        });
    }

    private function seedSelamHardwareData(Tenant $tenant): void
    {
        $owner = $this->seedStaff(
            $tenant,
            [
                'name' => 'Selam Haile',
                'username' => 'selam',
                'email' => 'owner@selam-shop.local',
                'phone' => '+251 900 000 003',
                'role' => 'owner',
            ],
            [
                ['name' => 'Dawit Mekonnen', 'email' => 'manager@selam-shop.local', 'role' => 'manager'],
                ['name' => 'Hanna Alemu', 'email' => 'cashier@selam-shop.local', 'role' => 'cashier'],
            ],
        );

        $supplier = Supplier::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'name' => 'Punjab Hardware Imports'],
            [
                'contact_person' => 'Rajesh Kumar',
                'phone' => '+91 00000 00000',
                'email' => 'rajesh@punjabimports.test',
                'address' => 'Ludhiana, Punjab, India',
            ],
        );

        $tools = Category::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'slug' => 'hand-tools'],
            ['name' => 'Hand Tools', 'description' => 'Hammers, spanners, saws, and more.'],
        );

        $mart = Category::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'slug' => 'mini-mart'],
            ['name' => 'Mini-Mart', 'description' => 'Daily household essentials.'],
        );

        $items = [
            [
                'sku' => 'SH-HAM-001',
                'name' => 'Claw Hammer 16oz',
                'category_id' => $tools->id,
                'unit' => 'pcs',
                'selling_price' => 320.00,
                'low_stock_threshold' => 6,
                'parameters_json' => ['Weight' => '16 oz', 'Handle Material' => 'Fiberglass', 'Brand' => 'Stanley'],
                'qty_received' => 40,
                'unit_purchase_cost' => 240.00,
            ],
            [
                'sku' => 'SH-SPANNER-001',
                'name' => 'Adjustable Spanner 10"',
                'category_id' => $tools->id,
                'unit' => 'pcs',
                'selling_price' => 450.00,
                'low_stock_threshold' => 5,
                'parameters_json' => ['Size' => '10 inch', 'Material' => 'Chrome Vanadium'],
                'qty_received' => 30,
                'unit_purchase_cost' => 330.00,
            ],
            [
                'sku' => 'SH-NAIL-001',
                'name' => 'Common Nails 3 inch (per kg)',
                'category_id' => $tools->id,
                'unit' => 'kg',
                'selling_price' => 110.00,
                'low_stock_threshold' => 20,
                'parameters_json' => ['Length' => '3 inch', 'Packaging' => 'Bulk per kg'],
                'qty_received' => 25,
                'unit_purchase_cost' => 78.00,
            ],
            [
                'sku' => 'SH-SUGAR-001',
                'name' => 'White Sugar 1kg',
                'category_id' => $mart->id,
                'unit' => 'pcs',
                'selling_price' => 130.00,
                'low_stock_threshold' => 15,
                'parameters_json' => ['Volume' => '1 kg', 'Brand' => 'Finchaa'],
                'qty_received' => 8,
                'unit_purchase_cost' => 102.00,
            ],
            [
                'sku' => 'SH-OIL-001',
                'name' => 'Cooking Oil 5L',
                'category_id' => $mart->id,
                'unit' => 'pcs',
                'selling_price' => 1450.00,
                'low_stock_threshold' => 6,
                'parameters_json' => ['Volume' => '5 litres', 'Type' => 'Refined sunflower'],
                'qty_received' => 24,
                'unit_purchase_cost' => 1150.00,
            ],
        ];

        $this->seedProducts($tenant, $owner, $supplier, $items, 'Selam Hardware & Mini-Mart', ['received_date' => '2026-10-02', 'reference_no' => 'PH-9912',
            'notes' => 'Mixed hardware and mini-mart restock.', 'transport_total' => '1800', 'labor_total' => '700']);

        Customer::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'name' => 'Tigist Wolde'],
            ['phone' => '+251 900 000 004', 'credit_balance' => 750.00],
        );

        $this->seedCashSale($owner, 'SH-HAM-001', '2');

        Expense::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'title' => 'Electricity - September', 'expense_date' => '2026-09-12'],
            ['category' => 'Utilities', 'amount' => 1250.00],
        );
    }

    private function assignDemoPlan(Tenant $tenant): void
    {
        app(SubscriptionPlanSeeder::class)->run();
        $plan = SubscriptionPlan::query()->where('slug', SubscriptionPlan::SLUG)->firstOrFail();
        $tenant->forceFill(['plan_id' => $plan->id, 'plan_snapshot_json' => app(PlanEligibility::class)->snapshot($plan), 'assignment_starts_at' => now(), 'assignment_ends_at' => null])->save();
    }

    /**
     * Products with a price, and their first stock received and posted the way a shop would do it.
     *
     * @param  list<array<string, mixed>>  $products
     * @param  array<string, string>  $receipt
     */
    private function seedProducts(Tenant $tenant, User $owner, Supplier $supplier, array $products, string $shop, array $receipt): void
    {
        $lines = [];
        foreach ($products as $product) {
            $model = app(CatalogService::class)->product($owner, ['name' => $product['name'], 'sku' => $product['sku'], 'unit' => $product['unit'],
                'category_id' => $product['category_id'], 'description' => $product['name'].' available at '.$shop.'.',
                'selling_price' => number_format($product['selling_price'], 2, '.', ''), 'warn_below' => (string) $product['low_stock_threshold'],
                'specifications' => array_map(fn (string $key, string $value): array => ['key' => $key, 'value' => $value], array_keys($product['parameters_json']), array_values($product['parameters_json'])),
                'is_published_publicly' => true]);
            $lines[] = ['product_id' => $model->id, 'unit' => $product['unit'], 'quantity' => (string) $product['qty_received'],
                'unit_purchase_cost' => number_format($product['unit_purchase_cost'], 2, '.', ''), 'stock_status' => 'saleable'];
        }
        $inventory = app(InventoryService::class);
        $draft = $inventory->draft($owner, ['operation_key' => (string) Str::uuid(), 'supplier_id' => $supplier->id, 'lines' => $lines] + $receipt);
        $inventory->post($owner, $draft->id, $draft->lock_version, (string) Str::uuid());
    }

    /** One cash sale, in a cash box that is opened for it and closed again. */
    private function seedCashSale(User $owner, string $sku, string $quantity): void
    {
        $ledger = app(RetailLedger::class);
        $session = $ledger->drawer($owner, 'cash.open', ['operation_key' => (string) Str::uuid(), 'name' => 'Counter', 'amount' => '1000'])['id'];
        $product = Product::query()->where('sku', $sku)->firstOrFail();
        $checkout = app(CashCheckout::class);
        $cart = ['session' => $session, 'lines' => [['product_id' => $product->id, 'unit' => $product->unit, 'quantity' => $quantity]]];
        $quote = $checkout->quote($owner, $cart);
        $checkout->post($owner, $cart + ['token' => $quote['token'], 'tender' => $quote['total'], 'operation_key' => (string) Str::uuid()]);
        $ledger->drawer($owner, 'cash.close', ['operation_key' => (string) Str::uuid(), 'session' => $session,
            'amount' => Exact::format($ledger->expected($session), 2)]);
    }

    /**
     * Seed the owner plus any additional staff for a tenant.
     *
     * @param  array<string, mixed>  $ownerData
     * @param  array<int, array<string, string>>  $staff
     */
    private function seedStaff(Tenant $tenant, array $ownerData, array $staff = []): User
    {
        $owner = User::query()->updateOrCreate(
            ['email' => $ownerData['email']],
            [
                'tenant_id' => $tenant->id,
                'name' => $ownerData['name'],
                'username' => $ownerData['username'],
                'phone' => $ownerData['phone'],
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
                'is_otp_verified' => true,
                'role' => $ownerData['role'],
                'is_active' => true,
            ],
        );

        foreach ($staff as $member) {
            User::query()->updateOrCreate(
                ['email' => $member['email']],
                [
                    'tenant_id' => $tenant->id,
                    'name' => $member['name'],
                    'username' => explode('@', $member['email'])[0],
                    'phone' => null,
                    'password' => Hash::make('password'),
                    'email_verified_at' => now(),
                    'is_otp_verified' => true,
                    'role' => $member['role'],
                ],
            );
        }

        // Reloaded so the columns the database fills in, such as the session version, are on the model.
        return $owner->refresh();
    }

    private function seedCustomer(Tenant $tenant, string $name, string $phone, float $creditBalance): Customer
    {
        return Customer::query()->updateOrCreate(
            ['tenant_id' => $tenant->id, 'name' => $name],
            ['phone' => $phone, 'credit_balance' => $creditBalance],
        );
    }
}
