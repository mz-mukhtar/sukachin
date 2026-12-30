<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The number a person signs in with, one per account. Numbers already stored are left exactly as they are; a number
 * that two accounts share, or that is not a mobile number, is simply not usable for signing in until it is fixed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->string('login_phone', 20)->nullable()->unique());

        $accounts = [];
        foreach (DB::table('users')->whereNotNull('phone')->orderBy('id')->get(['id', 'phone']) as $user) {
            if (preg_match('/\A(?:\+?251|0)?([79]\d{8})\z/', preg_replace('/[\s().-]+/', '', $user->phone), $match) === 1) {
                $accounts['+251'.$match[1]][] = $user->id;
            }
        }
        foreach ($accounts as $number => $ids) {
            if (count($ids) === 1) {
                DB::table('users')->where('id', $ids[0])->update(['login_phone' => $number]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropUnique(['login_phone']);
            $table->dropColumn('login_phone');
        });
    }
};
