<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

class MakeMessageKeys extends Command
{
    protected $signature = 'messages:keys';

    protected $description = 'Make the key pair for phone messages and print the lines for .env';

    public function handle(): int
    {
        $keys = VAPID::createVapidKeys();
        $this->line('PUSH_PUBLIC_KEY='.$keys['publicKey']);
        $this->line('PUSH_PRIVATE_KEY='.$keys['privateKey']);
        $this->comment('Put both lines in .env once. Keep the private key secret. New keys turn every phone off.');

        return self::SUCCESS;
    }
}
