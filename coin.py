import pygame


class Coin:
    def __init__(self, game, id, coin_num):
        self.img = pygame.image.load(game.resource_path('res/pic/coins/coin_1.png'))
        self.game = game
        self.loc = ()
        self.ang = 0
        self.id = id
        self.num = coin_num

    def display(self):
        if str(self.game.ui4.i) not in list(self.game.data['data']['coin_collected'].keys()) or self.id not in self.game.data['data']['coin_collected'][str(self.game.ui4.i)]:
            self.game.blit_to_sc(self.img, self.loc, self.ang)
