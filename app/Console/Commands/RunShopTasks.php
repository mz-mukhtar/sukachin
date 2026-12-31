<?php

namespace App\Console\Commands;

use App\Services\ShopTasks;
use Illuminate\Console\Command;

class RunShopTasks extends Command
{
    protected $signature = 'shop:tasks';

    protected $description = 'Send waiting messages and summaries, warn before plans end, and archive old payment photos';

    public function handle(ShopTasks $tasks): int
    {
        $tasks->run();

        return self::SUCCESS;
    }
}
