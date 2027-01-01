<?php

namespace App\Services;

use App\Models\Tenant;
use App\Models\User;
use App\Support\Capabilities;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/** The one picture a shop shows of itself: its logo, or a photo of the shop. Kept in `tenants.logo`. */
class ShopPicture
{
    private const LONGEST_SIDE = 1200;

    /** Wider than this is a photo of a place, shown across the shop page. Anything squarer is shown as a logo. */
    private const WIDE = 1.3;

    public function __construct(private ProductMedia $media, private ShopAdministration $admin, private Capabilities $access) {}

    public function replace(User $actor, Tenant $tenant, UploadedFile $file): void
    {
        $bytes = $this->media->sanitize($file, 'jpeg', self::LONGEST_SIDE);
        [$width, $height] = getimagesizefromstring($bytes);
        $path = 'tenants/'.$tenant->id.'/shop/'.Str::uuid().($width / $height > self::WIDE ? '-w' : '-s').'.jpg';
        if (! Storage::disk('local')->put($path, $bytes)) {
            throw ValidationException::withMessages(['image' => 'catalogui.storage_failed']);
        }
        try {
            $this->keep($actor, $tenant, $path);
        } catch (Throwable $exception) {
            Storage::disk('local')->delete($path);
            throw $exception;
        }
    }

    public function remove(User $actor, Tenant $tenant): void
    {
        $this->keep($actor, $tenant, null);
    }

    /** Only a file this service wrote for this shop is ever read or deleted. */
    public static function owned(?string $path, int $tenantId): bool
    {
        return $path !== null && preg_match('~\Atenants/'.$tenantId.'/shop/[a-f0-9-]{36}-[ws]\.jpg\z~', $path) === 1;
    }

    /** The address changes with the picture, so a phone may keep the copy it has. */
    public static function version(string $path): string
    {
        return substr(md5($path), 0, 8);
    }

    private function keep(User $actor, Tenant $tenant, ?string $path): void
    {
        DB::transaction(function () use ($actor, $tenant, $path): void {
            $current = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'shop.settings.update', $current), 403);
            $old = $current->logo;
            $current->forceFill(['logo' => $path])->save();
            $this->admin->audit($actor, $current, 'shop.picture', ['removed' => $path === null]);
            if (self::owned($old, (int) $current->id)) {
                DB::afterCommit(fn () => Storage::disk('local')->delete($old));
            }
        }, 3);
    }
}
