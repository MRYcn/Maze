import pygame
import math

from maps import Map_Manager


# navigator image and manager

class Navigator:
    def __init__(self, game):
        self.img = pygame.image.load(game.resource_path('res/pic/navigator.png'))
        self.img.set_alpha(200)
        self.game = game
        self.RW = game.REF_WIDTH
        self.RH = game.REF_HEIGHT
        self.loc = (600, 255)
        self.ang = 90
        self.press_pos = False
        self.moving = False

        self.mm = Map_Manager(self)
        self.end = None
        self.start = None
        self.coin_sufs=[]

        self.directional_guidance = game.data['data']['preference']['directional_guidance']


    def update(self):  # st:game.st
        self.mm.update()
        if self.game.st == 4:
            return
        if self.game.beginning:
            self.update0()
            if not self.end:
                for suf in self.mm.map_sufs:
                    if suf.__class__.__name__ == 'End':
                        self.end = suf

                self.directional_guidance = self.game.data['data']['preference']['directional_guidance']

            if not self.coin_sufs:
                for suf in self.mm.map_sufs:
                    if suf.__class__.__name__ == 'Coin':
                        self.coin_sufs.append(suf)

        if self.coin_sufs:
            for suf in self.coin_sufs:
                if suf.__class__.__name__ == "Coin" and suf.loc == (600, 255):
                    if str(self.game.ui4.i) not in list(self.game.data['data']['coin_collected'].keys()) or (str(self.game.ui4.i) in list(self.game.data['data']['coin_collected'].keys()) and suf.id not in self.game.data['data']['coin_collected'][str(self.game.ui4.i)]):
                        self.game.data['data']['coins'] += suf.num
                        if str(self.game.ui4.i) not in list(self.game.data['data']['coin_collected'].keys()):
                            self.game.data['data']['coin_collected'][str(self.game.ui4.i)] = []
                        self.game.data['data']['coin_collected'][str(self.game.ui4.i)].append(suf.id)
                        break



        if self.end and self.end.loc == (600, 255):
            self.game.st = 9
            self.end = None
            self.coin_sufs = []
            self.game.beginning = True
            tmp_coin_addition = self.mm.map_info['base_coin']
            if self.game.ui4.i + 1 not in self.game.data['data']['map']:
                self.game.data['data']['map'].append(self.game.ui4.i + 1)
                tmp_coin_addition += self.mm.map_info['pass_coin']
                if not self.game.data['data']['preference']['directional_guidance']:
                    tmp_coin_addition += 2
                self.game.ui4.update_progress()
            self.game.data['data']['coins'] += tmp_coin_addition
            self.game.ui9.coin_addition = tmp_coin_addition
            self.game.ui4.update_coin()
            return

        self.mm.display()
        if self.end and self.directional_guidance: #即end仍在UI上，游戏进行中
            self.game.draw_line((255, 0, 0), self.loc, self.end.loc)
        self.game.blit_to_sc(self.img, self.loc, -90 + self.ang)

    def update0(self):
        x, y = self.game.mouse_pos
        if self.game.w / self.game.h >= 2.19:
            x, y = x * self.RH / self.game.h, y * self.RH / self.game.h
        else:
            x, y = x * self.game.REF_WIDTH / self.game.w, y * self.game.REF_WIDTH / self.game.w
        dx, dy = x - 600, 255 - y
        if dx == 0:
            if dy > 0:
                ang = 90
            else:
                ang = -90
        elif dx > 0:
            ang = math.degrees(math.atan(dy / dx))
        else:
            ang = math.degrees(math.atan(dy / dx)) + 180
        if ang < 0:
            ang += 360
        self.ang = ang
